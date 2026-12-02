import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import type { StoredJob } from "@/lib/job-store";

/**
 * Offerte lette dal CMS (cms.quase.pt), fase J4 del piano «vagas IT a vir do CMS» (02/12/2026).
 *
 * - Spento di default: serve CMS_JOBS=1 + CMS_URL + CMS_TENANT. Altrimenti il job-store legge jobs.json/jobs.db come sempre.
 * - Si usa solo in lettura: job-store.ts li chiama da readJobsSource(); la scrittura (/api/ingest) resta sul file.
 * - Stesso schema di cms-settings.ts: node:http, stato in globalThis, copia su disco, CMS via localhost.
 * - GET {CMS_URL}/api/site-jobs?tenant=… → {updatedAt, jobs[]} (tutte le offerte, anche scadute/duplicate).
 * - Cache 60 s con una sola richiesta in volo. Se il CMS non risponde: ultima versione buona in memoria,
 *   poi DATA_DIR/cms-jobs-last.json, poi (decide il chiamante) il file jobs.json. Mai zero offerte per un guasto del CMS.
 * - Solo lato server (usa fs/http).
 */
export type CmsJobsFile = { updatedAt: string; jobs: StoredJob[] };
export type CmsJobsSnapshot = {
  file: CmsJobsFile;
  /** Cambia solo quando cambia il contenuto (hash): la cache derivata del job-store non si ricostruisce per niente. */
  version: number;
  source: "cms" | "memory" | "disk";
};

const TTL_MS = 60_000;
const RETRY_AFTER_FAIL_MS = 15_000;
const TIMEOUT_MS = 8_000; // socket inattivo
const DEADLINE_MS = 15_000; // tempo totale del pedido
const MAX_BYTES = 60_000_000; // il catalogo IT pesa ~6 MB (2 200 offerte)

type Store = {
  at: number;
  ttl: number;
  snapshot: (CmsJobsSnapshot & { hash: string }) | null;
  inflight: Promise<CmsJobsSnapshot | null> | null;
  generation: number;
  lastLog: Record<string, number>;
};
const store: Store = ((globalThis as { __cmsJobsStore?: Store }).__cmsJobsStore ??= {
  at: 0,
  ttl: 0,
  snapshot: null,
  inflight: null,
  generation: 0,
  lastLog: {},
});

export function cmsJobsEnabled() {
  return process.env.CMS_JOBS === "1" && !!process.env.CMS_URL && !!process.env.CMS_TENANT;
}

/** Log con limite (una volta al minuto per tipo) per non riempire il journal se il CMS resta giù. */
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
    // disco non scrivibile: si continua con la memoria
  }
}

function getBody(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value: string | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      resolve(value);
    };
    const mod = url.startsWith("https:") ? https : http;
    const req = mod.get(url, { timeout: TIMEOUT_MS, headers: { accept: "application/json" } }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        logOnce("status", `CMS ha risposto ${res.statusCode}`);
        done(null);
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_BYTES) {
          logOnce("size", `risposta oltre ${MAX_BYTES} byte: scartata`);
          req.destroy();
          done(null);
          return;
        }
        chunks.push(chunk);
      });
      res.on("end", () => done(Buffer.concat(chunks).toString("utf8")));
      res.on("error", () => done(null));
    });
    const deadline = setTimeout(() => {
      logOnce("deadline", `pedido oltre ${DEADLINE_MS} ms`);
      req.destroy();
      done(null);
    }, DEADLINE_MS);
    req.on("timeout", () => req.destroy());
    req.on("error", (error) => {
      logOnce("error", `CMS non raggiungibile: ${error.message}`);
      done(null);
    });
  });
}

const SECTORS = new Set(["pubblico", "privato", "accreditato"]);
const STATUSES = new Set(["published", "pending_review", "hidden", "expired", "duplicate"]);

const str = (value: unknown, fallback = ""): string => (typeof value === "string" ? value : fallback);
const strOrNull = (value: unknown): string | null => (typeof value === "string" ? value : null);

/** Risposta del CMS → StoredJob, campo per campo (vedi cms-payload/src/lib/job-read-cache.ts, toJob). null = record inutilizzabile. */
export function cmsJobToStoredJob(raw: unknown): StoredJob | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id);
  const slug = str(r.slug);
  const title = str(r.title);
  if (!id || !slug || !title) return null;
  const status = str(r.status);
  const sector = str(r.sector);
  const job: StoredJob = {
    id,
    slug,
    title,
    company: str(r.company),
    locationDistrict: str(r.locationDistrict),
    locationConcelho: strOrNull(r.locationConcelho),
    profession: str(r.profession),
    specialty: strOrNull(r.specialty),
    sector: (SECTORS.has(sector) ? sector : "privato") as StoredJob["sector"],
    contractType: strOrNull(r.contractType),
    description: str(r.description),
    requirements: strOrNull(r.requirements),
    salary: strOrNull(r.salary),
    applicationUrl: str(r.applicationUrl),
    source: str(r.source),
    sourceId: str(r.sourceId),
    dedupeHash: str(r.dedupeHash),
    status: (STATUSES.has(status) ? status : "hidden") as StoredJob["status"],
    reviewReason: strOrNull(r.reviewReason),
    publishedAt: strOrNull(r.publishedAt),
    expiresAt: strOrNull(r.expiresAt),
    lastSeenAt: strOrNull(r.lastSeenAt),
    createdAt: str(r.createdAt, new Date(0).toISOString()),
    updatedAt: str(r.updatedAt, new Date(0).toISOString()),
  };
  return job;
}

function parseBody(body: string): CmsJobsFile | null {
  try {
    const parsed = JSON.parse(body) as { updatedAt?: unknown; jobs?: unknown };
    if (!parsed || !Array.isArray(parsed.jobs)) return null;
    const jobs: StoredJob[] = [];
    for (const raw of parsed.jobs) {
      const job = cmsJobToStoredJob(raw);
      if (job) jobs.push(job);
    }
    // Registri scartati = dati strani: meglio la riserva che un catalogo incompleto.
    if (jobs.length !== parsed.jobs.length) {
      logOnce("invalid", `${parsed.jobs.length - jobs.length} registos inválidos: resposta recusada`);
      return null;
    }
    return { updatedAt: str(parsed.updatedAt, new Date().toISOString()), jobs };
  } catch {
    return null;
  }
}

function makeSnapshot(body: string, source: CmsJobsSnapshot["source"]) {
  const file = parseBody(body);
  if (!file) return null;
  const prev = store.snapshot;
  const hash = createHash("sha1").update(body).digest("hex");
  // Un catalogo che crolla (< metà) o vuoto è quasi certamente un guasto, non una vera cancellazione.
  if (file.jobs.length === 0 || (prev && prev.file.jobs.length >= 100 && file.jobs.length < prev.file.jobs.length / 2)) {
    logOnce("shrink", `catalogo sospetto (${file.jobs.length} offerte, prima ${prev?.file.jobs.length ?? 0}): scartato`);
    return null;
  }
  if (prev && prev.hash === hash) return { snapshot: prev, changed: false };
  return { snapshot: { file, version: (prev?.version ?? 0) + 1, source, hash }, changed: true };
}

async function refresh(): Promise<CmsJobsSnapshot | null> {
  const base = process.env.CMS_URL!.replace(/\/$/, "");
  const tenant = process.env.CMS_TENANT!;
  const generation = store.generation;
  const body = await getBody(`${base}/api/site-jobs?tenant=${encodeURIComponent(tenant)}`);
  // revalidate chiamato nel frattempo: questa risposta può essere vecchia, non va in cache.
  const stale = generation !== store.generation;
  const made = body ? makeSnapshot(body, "cms") : null;
  if (made && !stale) {
    if (made.changed) {
      store.snapshot = made.snapshot;
      writeDisk(body!);
    }
    store.snapshot = { ...store.snapshot!, source: "cms" };
    store.at = Date.now();
    store.ttl = TTL_MS;
    return store.snapshot;
  }
  if (made && stale) return made.snapshot;
  // Il CMS ha fallito: memoria → disco → null (il chiamante usa jobs.json).
  store.at = Date.now();
  store.ttl = RETRY_AFTER_FAIL_MS;
  if (store.snapshot) {
    logOnce("fallback", `CMS indisponibile: si usa l'ultima versione in memoria (${store.snapshot.file.jobs.length} offerte)`);
    store.snapshot = { ...store.snapshot, source: "memory" };
    return store.snapshot;
  }
  const disk = readDisk();
  const fromDisk = disk ? makeSnapshot(disk, "disk") : null;
  if (fromDisk) {
    store.snapshot = fromDisk.snapshot;
    logOnce("fallback", `CMS indisponibile: si usa la copia su disco (${fromDisk.snapshot.file.jobs.length} offerte)`);
    return store.snapshot;
  }
  logOnce("fallback", "CMS indisponibile e nessuna copia: si usa jobs.json");
  return null;
}

/** Offerte del CMS (cache 60 s, una sola richiesta in volo). null = niente dati: il chiamante usa il file. */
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

/** Chiamato da /api/revalidate: la prossima lettura torna al CMS (la copia in memoria resta come riserva). */
export function resetCmsJobsCache() {
  store.generation += 1;
  store.at = 0;
  store.ttl = 0;
  store.inflight = null;
}
