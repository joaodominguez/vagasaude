import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";

/**
 * Leitor genérico de conteúdo do CMS (páginas fixas, modelos de email, portais), mesmo padrão de cms-articles.ts:
 * - leitura SÍNCRONA: memória (globalThis) -> cópia em disco DATA_DIR/cms-<nome>-last.json -> null (o chamador usa o código);
 * - refresh em segundo plano (sem espera) com ETag quando a cópia tem mais de 60 s;
 * - respostas inválidas ou vazias são recusadas (mantém-se a versão anterior; log no máximo 1 linha/min);
 * - `refresh(true)` ignora o ETag (usado por /api/revalidate);
 * - node:http e não fetch; no build (NEXT_PHASE) não há rede;
 * - só do lado do servidor.
 */
export type SourceConfig<T> = {
  name: string;
  /** Caminho no CMS, p. ex. /api/site-content/pages */
  endpoint: string;
  /** Acrescenta ?tenant= */
  tenant: boolean;
  /** Valida e normaliza o corpo (lança se for inválido). */
  parse: (body: unknown) => T;
  /** Tem de dar true para o interruptor estar ligado (além de CMS_URL/CMS_TOKEN). */
  flag: () => boolean;
};

type Snapshot<T> = { etag: string | null; updatedAt: string | null; data: T; raw: unknown; at: number };
type Store<T> = {
  snap: Snapshot<T> | null;
  diskTried: boolean;
  inflight: Promise<boolean> | null;
  lastAttempt: number;
  lastLog: number;
};

const STALE_MS = 60_000;
const TIMEOUT_MS = 3_000;
const MAX_BYTES = 8_000_000;
const LOG_EVERY_MS = 60_000;

type FetchResult =
  | { status: 304 }
  | { status: 200; body: unknown; etag: string | null }
  | { status: "error"; reason: string };

function request(url: string, token: string, etag: string | null): Promise<FetchResult> {
  return new Promise((resolve) => {
    const mod = url.startsWith("https:") ? https : http;
    const headers: Record<string, string> = { accept: "application/json", authorization: `Bearer ${token}` };
    if (etag) headers["if-none-match"] = etag;
    const req = mod.get(url, { timeout: TIMEOUT_MS, headers }, (res) => {
      if (res.statusCode === 304) {
        res.resume();
        resolve({ status: 304 });
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        resolve({ status: "error", reason: `HTTP ${res.statusCode}` });
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_BYTES) {
          req.destroy();
          resolve({ status: "error", reason: "resposta demasiado grande" });
          return;
        }
        chunks.push(chunk);
      });
      res.on("end", () => {
        try {
          const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
          const header = res.headers.etag;
          resolve({ status: 200, body, etag: typeof header === "string" ? header : null });
        } catch {
          resolve({ status: "error", reason: "JSON inválido" });
        }
      });
      res.on("error", () => resolve({ status: "error", reason: "erro de leitura" }));
    });
    req.on("timeout", () => req.destroy());
    req.on("error", () => resolve({ status: "error", reason: "CMS inacessível" }));
  });
}

export function cmsBaseEnabled(): boolean {
  return !!process.env.CMS_URL && !!process.env.CMS_TENANT && !!process.env.CMS_INGEST_TOKEN;
}

export function createCmsSource<T>(cfg: SourceConfig<T>) {
  const key = `__cmsSource_${cfg.name}`;
  const g = globalThis as unknown as Record<string, Store<T> | undefined>;
  const store: Store<T> = (g[key] ??= { snap: null, diskTried: false, inflight: null, lastAttempt: 0, lastLog: 0 });

  const enabled = () => cfg.flag() && cmsBaseEnabled();

  function log(message: string) {
    const now = Date.now();
    if (now - store.lastLog < LOG_EVERY_MS) return;
    store.lastLog = now;
    console.warn(`[cms-${cfg.name}] ${message}`);
  }

  const diskFile = () => (process.env.DATA_DIR ? path.join(process.env.DATA_DIR, `cms-${cfg.name}-last.json`) : null);

  function loadDisk(): Snapshot<T> | null {
    const file = diskFile();
    if (!file) return null;
    try {
      const raw = JSON.parse(fs.readFileSync(file, "utf8")) as { etag?: string | null; updatedAt?: string | null; body: unknown };
      // at=0: a cópia em disco conta como velha, por isso arranca logo um refresh em segundo plano
      return { etag: raw.etag ?? null, updatedAt: raw.updatedAt ?? null, data: cfg.parse(raw.body), raw: raw.body, at: 0 };
    } catch {
      return null;
    }
  }

  function writeDisk(snap: Snapshot<T>) {
    const file = diskFile();
    if (!file) return;
    try {
      const tmp = `${file}.tmp-${process.pid}`;
      fs.writeFileSync(tmp, JSON.stringify({ etag: snap.etag, updatedAt: snap.updatedAt, body: snap.raw }));
      fs.renameSync(tmp, file);
    } catch {
      // disco não gravável: continua com a memória
    }
  }

  async function doRefresh(force: boolean): Promise<boolean> {
    const base = process.env.CMS_URL!.replace(/\/$/, "");
    const url = `${base}${cfg.endpoint}${cfg.tenant ? `?tenant=${encodeURIComponent(process.env.CMS_TENANT!)}` : ""}`;
    const prev = store.snap;
    const res = await request(url, process.env.CMS_INGEST_TOKEN!, force ? null : (prev?.etag ?? null));
    if (res.status === "error") {
      log(`refresh falhou, mantém-se a versão anterior (${res.reason})`);
      return false;
    }
    if (res.status === 304) {
      if (prev) prev.at = Date.now();
      return true;
    }
    try {
      const data = cfg.parse(res.body);
      const body = res.body as { updatedAt?: unknown; version?: unknown };
      const etag = res.etag ?? (body.version != null ? `"${String(body.version)}"` : null);
      const next: Snapshot<T> = {
        etag,
        updatedAt: typeof body.updatedAt === "string" ? body.updatedAt : null,
        data,
        raw: res.body,
        at: Date.now(),
      };
      const changed = !prev || prev.etag !== etag || JSON.stringify(prev.raw) !== JSON.stringify(res.body) || force;
      store.snap = next;
      if (changed) writeDisk(next);
      return true;
    } catch (error) {
      log(`resposta recusada, mantém-se a versão anterior (${(error as Error).message})`);
      return false;
    }
  }

  /** Refresh do CMS. force=true ignora o ETag. Nunca lança. */
  function refresh(force = false): Promise<boolean> {
    if (!enabled()) return Promise.resolve(false);
    if (store.inflight) {
      return force ? store.inflight.then(() => refresh(true)) : store.inflight;
    }
    store.lastAttempt = Date.now();
    const run = doRefresh(force)
      .catch((error: Error) => {
        log(`erro inesperado (${error.message})`);
        return false;
      })
      .finally(() => {
        store.inflight = null;
      });
    store.inflight = run;
    return run;
  }

  /** Leitura síncrona: memória -> disco -> null. Pode lançar refresh em segundo plano, nunca o espera. */
  function read(): T | null {
    if (!enabled()) return null;
    if (!store.snap && !store.diskTried) {
      store.diskTried = true;
      store.snap = loadDisk();
    }
    if (process.env.NEXT_PHASE !== "phase-production-build" && !store.inflight) {
      const last = Math.max(store.snap?.at ?? 0, store.lastAttempt);
      if (Date.now() - last > STALE_MS) void refresh(false);
    }
    return store.snap ? store.snap.data : null;
  }

  return { enabled, read, refresh, log };
}

export function cmsPagesFlag(): boolean {
  return process.env.CMS_PAGES === "1";
}
export function cmsEmailsFlag(): boolean {
  return process.env.CMS_EMAILS === "1";
}
