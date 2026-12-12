import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";

/**
 * Recruitment notices kept in the CMS (Saúde NG only; user request 12/12/2026: «passa os avisos de recrutamento para o CMS»).
 *
 * - Off by default: needs CMS_RECRUITMENT=1 + CMS_URL + CMS_TENANT + CMS_INGEST_TOKEN. Otherwise recruitment.ts uses
 *   DATA_DIR/recruitment.json only, as before.
 * - Writing: after /api/recruitment/ingest writes recruitment.json (normalised by noticeToExercise), the WHOLE list is sent to
 *   POST {CMS_URL}/api/site-jobs/ingest/recruitment. The file stays written too (fallback).
 * - Reading: GET {CMS_URL}/api/site-jobs/records/recruitment?tenant=… → {updatedAt, version, exercises[]} (ETag/304).
 *   The pages read synchronously: they get the last good copy (memory, then DATA_DIR/cms-recruitment-last.json) and a refresh
 *   runs in the background every 60 s. null = no CMS copy yet: the caller uses recruitment.json.
 * - Server side only (uses fs/http).
 */
type Feed = { version: string; exercises: unknown[] };
type Store = { at: number; feed: Feed | null; etag: string | null; inflight: boolean; lastLog: Record<string, number> };

const TTL_MS = 60_000;
const TIMEOUT_MS = 8_000;
const MAX_BYTES = 5_000_000;

const store: Store = ((globalThis as { __cmsRecruitmentStore?: Store }).__cmsRecruitmentStore ??= {
  at: 0,
  feed: null,
  etag: null,
  inflight: false,
  lastLog: {},
});

export function cmsRecruitmentEnabled() {
  return (
    process.env.CMS_RECRUITMENT === "1" && !!process.env.CMS_URL && !!process.env.CMS_TENANT && !!process.env.CMS_INGEST_TOKEN
  );
}

function logOnce(key: string, message: string) {
  const now = Date.now();
  if (now - (store.lastLog[key] ?? 0) < 60_000) return;
  store.lastLog[key] = now;
  console.warn(`[cms-recruitment] ${message}`);
}

function diskFile(): string | null {
  const dir = process.env.DATA_DIR;
  return dir ? path.join(dir, "cms-recruitment-last.json") : null;
}

function parse(body: string): Feed | null {
  try {
    const parsed = JSON.parse(body) as { version?: unknown; exercises?: unknown };
    if (!parsed || !Array.isArray(parsed.exercises)) return null;
    const ok = parsed.exercises.every((e) => {
      const r = e as Record<string, unknown> | null;
      return !!r && typeof r.slug === "string" && typeof r.title === "string" && typeof r.officialUrl === "string";
    });
    if (!ok) {
      logOnce("invalid", "invalid notices in the CMS response: ignored");
      return null;
    }
    return { version: typeof parsed.version === "string" ? parsed.version : String(body.length), exercises: parsed.exercises };
  } catch {
    return null;
  }
}

function request(method: "GET" | "POST", url: string, body: string | null, etag: string | null) {
  return new Promise<{ status: number; body: string; etag: string | null } | null>((resolve) => {
    const headers: Record<string, string> = { accept: "application/json", authorization: `Bearer ${process.env.CMS_INGEST_TOKEN}` };
    if (etag) headers["if-none-match"] = etag;
    if (body != null) {
      headers["content-type"] = "application/json";
      headers["content-length"] = String(Buffer.byteLength(body));
    }
    const mod = url.startsWith("https:") ? https : http;
    const req = mod.request(url, { method, timeout: TIMEOUT_MS, headers }, (res) => {
      const chunks: Buffer[] = [];
      let size = 0;
      res.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_BYTES) req.destroy();
        else chunks.push(chunk);
      });
      res.on("end", () => {
        const tag = res.headers.etag;
        resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8"), etag: typeof tag === "string" ? tag : null });
      });
      res.on("error", () => resolve(null));
    });
    req.on("timeout", () => req.destroy());
    req.on("error", (error) => {
      logOnce("error", `CMS unreachable: ${error.message}`);
      resolve(null);
    });
    if (body != null) req.write(body);
    req.end();
  });
}

const base = () => process.env.CMS_URL!.replace(/\/$/, "");

async function refresh() {
  const res = await request(
    "GET",
    `${base()}/api/site-jobs/records/recruitment?tenant=${encodeURIComponent(process.env.CMS_TENANT!)}`,
    null,
    store.feed ? store.etag : null,
  );
  store.at = Date.now();
  if (res?.status === 304) return;
  if (res?.status !== 200) {
    logOnce("status", `CMS responded ${res?.status ?? "nothing"}: keeping the last copy`);
    return;
  }
  const feed = parse(res.body);
  if (!feed) return;
  // An empty list when we had notices is almost certainly a fault (notices are never deleted, they close).
  if (feed.exercises.length === 0 && (store.feed?.exercises.length ?? 0) > 0) {
    logOnce("empty", "CMS returned no notices: keeping the last copy");
    return;
  }
  store.feed = feed;
  store.etag = res.etag;
  const file = diskFile();
  if (file) {
    try {
      fs.writeFileSync(`${file}.tmp-${process.pid}`, res.body);
      fs.renameSync(`${file}.tmp-${process.pid}`, file);
    } catch {
      // disk not writable: memory only
    }
  }
}

/** Notices from the CMS, synchronously: the last good copy (memory → disk). Starts a background refresh when stale. */
export function cmsRecruitmentFeed(): Feed | null {
  if (!cmsRecruitmentEnabled()) return null;
  if (!store.feed) {
    const file = diskFile();
    try {
      store.feed = file ? parse(fs.readFileSync(file, "utf8")) : null;
    } catch {
      store.feed = null;
    }
  }
  if (Date.now() - store.at >= TTL_MS && !store.inflight) {
    store.inflight = true;
    store.at = Date.now();
    void refresh().finally(() => {
      store.inflight = false;
    });
  }
  return store.feed && store.feed.exercises.length ? store.feed : null;
}

/** Sends the whole stored list to the CMS (after an ingest). Never throws: a failure is logged and the file stays the fallback. */
export async function mirrorRecruitmentToCms(exercises: unknown[]): Promise<boolean> {
  if (!cmsRecruitmentEnabled()) return false;
  const res = await request(
    "POST",
    `${base()}/api/site-jobs/ingest/recruitment`,
    JSON.stringify({ tenant: process.env.CMS_TENANT, exercises }),
    null,
  );
  if (res?.status !== 200) {
    logOnce("mirror", `mirror to the CMS failed (${res?.status ?? "no answer"}): ${res?.body.slice(0, 200) ?? ""}`);
    return false;
  }
  store.at = 0; // next read goes back to the CMS
  await refresh();
  return true;
}
