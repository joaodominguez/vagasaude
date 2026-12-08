import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import type { StoredJob } from "@/lib/job-store";

/**
 * Jobs read from the CMS (phase J4: job listings served from the CMS).
 *
 * - Off by default: needs CMS_JOBS=1 + CMS_URL + CMS_TENANT + CMS_INGEST_TOKEN (read key, for this API only). Otherwise the job-store reads jobs.json/jobs.db as usual.
 * - Used for reading only: job-store.ts calls it from readJobsSource(); writing (/api/ingest) stays on the file.
 * - Same design as cms-settings.ts: node:http, state in globalThis, disk copy, CMS via localhost.
 * - GET {CMS_URL}/api/site-jobs/records?tenant=… (Bearer CMS_INGEST_TOKEN) → {updatedAt, version, jobs[]}: the EXACT records of jobs.json,
 *   already in the StoredJob format (no conversion). ETag "v<version>": with If-None-Match the CMS answers 304 and the copy is reused.
 * - 60 s cache with a single request in flight. If the CMS does not respond: last good version in memory,
 *   then DATA_DIR/cms-jobs-last.json, then (the caller decides) the jobs.json file. Never zero jobs because of a CMS fault.
 * - Server side only (uses fs/http).
 */
export type CmsJobsFile = { updatedAt: string; jobs: StoredJob[] };
export type CmsJobsSnapshot = {
  file: CmsJobsFile;
  /** Changes only when the content changes (hash): the job-store derived cache is not rebuilt for nothing. */
  version: number;
  source: "cms" | "memory" | "disk";
};

const TTL_MS = 60_000;
const RETRY_AFTER_FAIL_MS = 15_000;
const TIMEOUT_MS = 8_000; // idle socket
const DEADLINE_MS = 15_000; // total request time
const MAX_BYTES = 60_000_000; // the catalogue weighs a few MB (thousands of jobs)

type Store = {
  at: number;
  ttl: number;
  snapshot: (CmsJobsSnapshot & { hash: string }) | null;
  inflight: Promise<CmsJobsSnapshot | null> | null;
  generation: number;
  /** ETag of the last 200 response from the CMS (not kept on disk: after a restart it is downloaded in full). */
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

/** Rate-limited log (once a minute per type) so the journal does not fill up if the CMS stays down. */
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
    // disk not writable: carry on with memory only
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
        logOnce("status", `CMS responded ${res.statusCode}`);
        done(null);
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_BYTES) {
          logOnce("size", `response over ${MAX_BYTES} bytes: discarded`);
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
      logOnce("deadline", `request over ${DEADLINE_MS} ms`);
      req.destroy();
      done(null);
    }, DEADLINE_MS);
    req.on("timeout", () => req.destroy());
    req.on("error", (error) => {
      logOnce("error", `CMS unreachable: ${error.message}`);
      done(null);
    });
  });
}

const STATUSES = new Set(["published", "pending_review", "hidden", "expired", "duplicate"]);

/** CMS records are already StoredJob: only the minimal shape is checked (id, slug, status). */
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
    // Invalid records = odd data: better the fallback than an incomplete catalogue.
    const bad = jobs.filter((job) => !validShape(job)).length;
    if (bad > 0) {
      logOnce("invalid", `${bad} invalid records: response rejected`);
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
  // A catalogue that collapses (< half) or is empty is almost certainly a fault, not a real deletion.
  if (file.jobs.length === 0 || (prev && prev.file.jobs.length >= 100 && file.jobs.length < prev.file.jobs.length / 2)) {
    logOnce("shrink", `suspicious catalogue (${file.jobs.length} jobs, before ${prev?.file.jobs.length ?? 0}): discarded`);
    return null;
  }
  if (prev && prev.hash === hash) return { snapshot: prev, changed: false };
  return { snapshot: { file, version: (prev?.version ?? 0) + 1, source, hash }, changed: true };
}

async function refresh(): Promise<CmsJobsSnapshot | null> {
  const base = process.env.CMS_URL!.replace(/\/$/, "");
  const tenant = process.env.CMS_TENANT!;
  const generation = store.generation;
  // ETag only if memory holds the copy of that same response (after a restart it is downloaded in full).
  const sent = store.snapshot && store.etag ? store.etag : null;
  const res = await getBody(`${base}/api/site-jobs/records?tenant=${encodeURIComponent(tenant)}`, sent);
  // revalidate called in the meantime: this response may be stale, it must not be cached.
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
  // The CMS failed: memory → disk → null (the caller uses jobs.json).
  store.at = Date.now();
  store.ttl = RETRY_AFTER_FAIL_MS;
  if (store.snapshot) {
    logOnce("fallback", `CMS unavailable: using the last version in memory (${store.snapshot.file.jobs.length} jobs)`);
    store.snapshot = { ...store.snapshot, source: "memory" };
    return store.snapshot;
  }
  const disk = readDisk();
  const fromDisk = disk ? makeSnapshot(disk, "disk") : null;
  if (fromDisk) {
    store.snapshot = fromDisk.snapshot;
    store.etag = null;
    logOnce("fallback", `CMS unavailable: using the disk copy (${fromDisk.snapshot.file.jobs.length} jobs)`);
    return store.snapshot;
  }
  logOnce("fallback", "CMS unavailable and no copy: using jobs.json");
  return null;
}

/** Jobs from the CMS (60 s cache, a single request in flight). null = no data: the caller uses the file. */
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

/** Called by /api/revalidate: the next read goes back to the CMS (the in-memory copy stays as a fallback). */
export function resetCmsJobsCache() {
  store.generation += 1;
  store.at = 0;
  store.ttl = 0;
  store.inflight = null;
}
