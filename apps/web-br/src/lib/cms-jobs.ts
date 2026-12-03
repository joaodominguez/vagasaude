import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import type { StoredJob } from "@/lib/job-store";

/**
 * Vagas lidas do CMS (fase J4 do plano «vagas a vir do CMS»).
 *
 * - Desligado por omissão: precisa de CMS_JOBS=1 + CMS_URL + CMS_TENANT + CMS_INGEST_TOKEN (chave de leitura, só para esta API).
 *   Caso contrário o job-store lê o jobs.json como sempre.
 * - Só se usa para leitura: job-store.ts chama-o a partir de readJobsSource(); a escrita (/api/ingest) continua no ficheiro.
 * - Mesmo esquema do cms-settings.ts: node:http, estado em globalThis, cópia em disco, CMS por localhost.
 * - GET {CMS_URL}/api/site-jobs/records?tenant=… (Bearer CMS_INGEST_TOKEN) → {updatedAt, version, jobs[]}: os registos EXATOS do
 *   jobs.json, já no formato StoredJob (sem conversão). ETag "v<version>": com If-None-Match o CMS responde 304 e reutiliza-se a cópia.
 * - Cache de 60 s com um só pedido em voo. Se o CMS não responde: última versão boa em memória,
 *   depois DATA_DIR/cms-jobs-last.json, depois (decide quem chama) o jobs.json. Nunca zero vagas por avaria do CMS.
 * - Só do lado do servidor (usa fs/http).
 */
export type CmsJobsFile = { updatedAt: string; jobs: StoredJob[] };
export type CmsJobsSnapshot = {
  file: CmsJobsFile;
  /** Só muda quando muda o conteúdo (hash): a cache derivada do job-store não se reconstrói em vão. */
  version: number;
  source: "cms" | "memory" | "disk";
};

const TTL_MS = 60_000;
const RETRY_AFTER_FAIL_MS = 15_000;
const TIMEOUT_MS = 8_000; // socket inativo
const DEADLINE_MS = 15_000; // tempo total do pedido
const MAX_BYTES = 250_000_000; // o catálogo do Saúde BR pesa ~65 MB (jobs.json em 12/2026): margem de ~4x

type Store = {
  at: number;
  ttl: number;
  snapshot: (CmsJobsSnapshot & { hash: string }) | null;
  inflight: Promise<CmsJobsSnapshot | null> | null;
  generation: number;
  /** ETag da última resposta 200 do CMS (não se guarda em disco: depois de um reinício descarrega-se por inteiro). */
  etag: string | null;
  lastLog: Record<string, number>;
};
const store: Store = ((globalThis as { __cmsJobsStore?: Store }).__cmsJobsStore ??= {
  at: 0,
  ttl: 0,
  snapshot: null,
  inflight: null,
  generation: 0,
  etag: null,
  lastLog: {},
});

export function cmsJobsEnabled() {
  return (
    process.env.CMS_JOBS === "1" && !!process.env.CMS_URL && !!process.env.CMS_TENANT && !!process.env.CMS_INGEST_TOKEN
  );
}

/** Log com limite (uma vez por minuto por tipo) para não encher o journal se o CMS ficar em baixo. */
function logOnce(key: string, message: string) {
  const now = Date.now();
  if (now - (store.lastLog[key] ?? 0) < 60_000) return;
  store.lastLog[key] = now;
  console.warn(`[cms-jobs] ${message}`);
}

function diskFile(): string | null {
  const dir = process.env.DATA_DIR;
  return dir ? path.join(dir, "cms-jobs-last.json") : null;
}

function readDisk(): string | null {
  const file = diskFile();
  if (!file) return null;
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

function writeDisk(body: string) {
  const file = diskFile();
  if (!file) return;
  try {
    const tmp = `${file}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, body);
    fs.renameSync(tmp, file);
  } catch {
    // disco não gravável: continua com a memória
  }
}

type Fetched = { status: 200; body: string; etag: string | null } | { status: 304 } | null;

function getBody(url: string, etag: string | null): Promise<Fetched> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value: Fetched) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      resolve(value);
    };
    const headers: Record<string, string> = {
      accept: "application/json",
      authorization: `Bearer ${process.env.CMS_INGEST_TOKEN}`,
    };
    if (etag) headers["if-none-match"] = etag;
    const mod = url.startsWith("https:") ? https : http;
    const req = mod.get(url, { timeout: TIMEOUT_MS, headers }, (res) => {
      if (res.statusCode === 304) {
        res.resume();
        done({ status: 304 });
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        logOnce("status", `o CMS respondeu ${res.statusCode}`);
        done(null);
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_BYTES) {
          logOnce("size", `resposta de mais de ${MAX_BYTES} bytes: descartada`);
          req.destroy();
          done(null);
          return;
        }
        chunks.push(chunk);
      });
      res.on("end", () => {
        const tag = res.headers.etag;
        done({ status: 200, body: Buffer.concat(chunks).toString("utf8"), etag: typeof tag === "string" ? tag : null });
      });
      res.on("error", () => done(null));
    });
    const deadline = setTimeout(() => {
      logOnce("deadline", `pedido de mais de ${DEADLINE_MS} ms`);
      req.destroy();
      done(null);
    }, DEADLINE_MS);
    req.on("timeout", () => req.destroy());
    req.on("error", (error) => {
      logOnce("error", `CMS inacessível: ${error.message}`);
      done(null);
    });
  });
}

const STATUSES = new Set(["published", "pending_review", "hidden", "expired", "duplicate"]);

/** Os registos do CMS já são StoredJob: só se verifica a forma mínima (id, slug, status). */
function validShape(raw: unknown): raw is StoredJob {
  if (!raw || typeof raw !== "object") return false;
  const r = raw as Record<string, unknown>;
  return (
    typeof r.id === "string" && !!r.id && typeof r.slug === "string" && !!r.slug &&
    typeof r.status === "string" && STATUSES.has(r.status)
  );
}

function parseBody(body: string): CmsJobsFile | null {
  try {
    const parsed = JSON.parse(body) as { updatedAt?: unknown; jobs?: unknown };
    if (!parsed || !Array.isArray(parsed.jobs)) return null;
    const jobs = parsed.jobs;
    // Registos inválidos = dados estranhos: melhor a reserva do que um catálogo incompleto.
    const bad = jobs.filter((job) => !validShape(job)).length;
    if (bad > 0) {
      logOnce("invalid", `${bad} registos inválidos: resposta recusada`);
      return null;
    }
    return {
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
      jobs: jobs as StoredJob[],
    };
  } catch {
    return null;
  }
}

function makeSnapshot(body: string, source: CmsJobsSnapshot["source"]) {
  const file = parseBody(body);
  if (!file) return null;
  const prev = store.snapshot;
  const hash = createHash("sha1").update(body).digest("hex");
  // Um catálogo que desaba (< metade) ou vazio é quase de certeza uma avaria, não uma verdadeira eliminação.
  if (file.jobs.length === 0 || (prev && prev.file.jobs.length >= 100 && file.jobs.length < prev.file.jobs.length / 2)) {
    logOnce("shrink", `catálogo suspeito (${file.jobs.length} vagas, antes ${prev?.file.jobs.length ?? 0}): descartado`);
    return null;
  }
  if (prev && prev.hash === hash) return { snapshot: prev, changed: false };
  return { snapshot: { file, version: (prev?.version ?? 0) + 1, source, hash }, changed: true };
}

async function refresh(): Promise<CmsJobsSnapshot | null> {
  const base = process.env.CMS_URL!.replace(/\/$/, "");
  const tenant = process.env.CMS_TENANT!;
  const generation = store.generation;
  // ETag só se em memória há a cópia dessa mesma resposta (depois de um reinício descarrega-se por inteiro).
  const sent = store.snapshot && store.etag ? store.etag : null;
  const res = await getBody(`${base}/api/site-jobs/records?tenant=${encodeURIComponent(tenant)}`, sent);
  // revalidate chamado entretanto: esta resposta pode ser velha, não vai para a cache.
  const stale = generation !== store.generation;
  if (res && res.status === 304 && store.snapshot && !stale) {
    store.snapshot = { ...store.snapshot, source: "cms" };
    store.at = Date.now();
    store.ttl = TTL_MS;
    return store.snapshot;
  }
  const made = res && res.status === 200 ? makeSnapshot(res.body, "cms") : null;
  if (made && !stale) {
    if (made.changed) {
      store.snapshot = made.snapshot;
      writeDisk(res!.status === 200 ? res!.body : "");
    }
    store.etag = res!.status === 200 ? res!.etag : null;
    store.snapshot = { ...store.snapshot!, source: "cms" };
    store.at = Date.now();
    store.ttl = TTL_MS;
    return store.snapshot;
  }
  if (made && stale) return made.snapshot;
  // O CMS falhou: memória → disco → null (quem chama usa o jobs.json).
  store.at = Date.now();
  store.ttl = RETRY_AFTER_FAIL_MS;
  if (store.snapshot) {
    logOnce("fallback", `CMS indisponível: usa-se a última versão em memória (${store.snapshot.file.jobs.length} vagas)`);
    store.snapshot = { ...store.snapshot, source: "memory" };
    return store.snapshot;
  }
  const disk = readDisk();
  const fromDisk = disk ? makeSnapshot(disk, "disk") : null;
  if (fromDisk) {
    store.snapshot = fromDisk.snapshot;
    store.etag = null;
    logOnce("fallback", `CMS indisponível: usa-se a cópia em disco (${fromDisk.snapshot.file.jobs.length} vagas)`);
    return store.snapshot;
  }
  logOnce("fallback", "CMS indisponível e sem cópia: usa-se o jobs.json");
  return null;
}

/** Vagas do CMS (cache de 60 s, um só pedido em voo). null = sem dados: quem chama usa o ficheiro. */
export async function getCmsJobs(): Promise<CmsJobsSnapshot | null> {
  if (!cmsJobsEnabled()) return null;
  if (store.snapshot && Date.now() - store.at < store.ttl) return store.snapshot;
  if (!store.inflight) {
    store.inflight = refresh().finally(() => {
      store.inflight = null;
    });
  }
  return store.inflight;
}

/** Chamado por /api/revalidate: a próxima leitura volta ao CMS (a cópia em memória fica como reserva). */
export function resetCmsJobsCache() {
  store.generation += 1;
  store.at = 0;
  store.ttl = 0;
  store.inflight = null;
}
