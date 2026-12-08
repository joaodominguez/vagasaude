import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";

/**
 * Articles read from the CMS.
 *
 * - Off by default: needs CMS_ARTICLES=1 + CMS_URL + CMS_TENANT + CMS_INGEST_TOKEN. Without them, news.ts reads
 *   the content/news folder as usual.
 * - SYNCHRONOUS read (listArticles/getArticle are synchronous and used in server components): source =
 *   memory (globalThis) -> disk copy DATA_DIR/cms-articles-last.json -> null (news.ts uses the .md files from the build).
 * - If the in-memory copy is older than 60 s, a conditional ETag request starts in the background (not awaited).
 * - /api/revalidate awaits a forced refresh (no ETag) before revalidatePath.
 * - Rejections (the previous version is kept, log at most 1 line/min): invalid or empty response, an md file that does not
 *   pass the parse (the same parseArticle as news.ts, passed as a callback), fewer than half of the articles.
 * - node:http and not fetch (like cms-settings.ts): a no-store fetch would make static/ISR pages dynamic.
 * - During the build (NEXT_PHASE=phase-production-build) there is no network access: the build is deterministic.
 * - Server side only.
 */
export type CmsRawArticle = { slug: string; md: string };
export type ParseFn = (filename: string, raw: string) => unknown;

type Snapshot = { etag: string | null; updatedAt: string | null; articles: CmsRawArticle[]; at: number };
type Store = {
  snap: Snapshot | null;
  diskTried: boolean;
  inflight: Promise<boolean> | null;
  lastAttempt: number;
  lastLog: number;
};

const STALE_MS = 60_000;
const TIMEOUT_MS = 3_000;
const MAX_BYTES = 8_000_000;
const LOG_EVERY_MS = 60_000;

const store: Store = ((globalThis as { __cmsArticlesStore?: Store }).__cmsArticlesStore ??= {
  snap: null,
  diskTried: false,
  inflight: null,
  lastAttempt: 0,
  lastLog: 0,
});

export function cmsArticlesEnabled(): boolean {
  return (
    process.env.CMS_ARTICLES === "1" &&
    !!process.env.CMS_URL &&
    !!process.env.CMS_TENANT &&
    !!process.env.CMS_INGEST_TOKEN
  );
}

function logLimited(message: string) {
  const now = Date.now();
  if (now - store.lastLog < LOG_EVERY_MS) return;
  store.lastLog = now;
  console.warn(`[cms-articles] ${message}`);
}

function diskFile(): string | null {
  const dir = process.env.DATA_DIR;
  return dir ? path.join(dir, "cms-articles-last.json") : null;
}

/** Validates the shape and parses each md with the site's parseArticle. Throws if anything is wrong. */
function validate(raw: unknown, parse: ParseFn): CmsRawArticle[] {
  const list = (raw as { articles?: unknown } | null)?.articles;
  if (!Array.isArray(list) || list.length === 0) throw new Error("article list empty or invalid");
  const seen = new Set<string>();
  const out: CmsRawArticle[] = [];
  for (const item of list as Array<Record<string, unknown>>) {
    const slug = item?.slug;
    const md = item?.md;
    if (typeof slug !== "string" || typeof md !== "string" || !slug || !md) throw new Error("article without slug/md");
    if (seen.has(slug)) throw new Error(`duplicate slug: ${slug}`);
    seen.add(slug);
    parse(`${slug}.md`, md); // throws if the front matter/fields are not valid
    out.push({ slug, md });
  }
  return out;
}

function loadDisk(parse: ParseFn): Snapshot | null {
  const file = diskFile();
  if (!file) return null;
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8")) as {
      etag?: string | null;
      updatedAt?: string | null;
    };
    const articles = validate(data, parse);
    // at=0: the disk copy counts as old, so a background refresh starts straight away
    return { etag: data.etag ?? null, updatedAt: data.updatedAt ?? null, articles, at: 0 };
  } catch {
    return null;
  }
}

function writeDisk(snap: Snapshot) {
  const file = diskFile();
  if (!file) return;
  try {
    const tmp = `${file}.tmp-${process.pid}`;
    fs.writeFileSync(
      tmp,
      JSON.stringify({ etag: snap.etag, updatedAt: snap.updatedAt, articles: snap.articles }),
    );
    fs.renameSync(tmp, file);
  } catch {
    // disk not writable: carry on with memory only
  }
}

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
          resolve({ status: "error", reason: "response too large" });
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
          resolve({ status: "error", reason: "invalid JSON" });
        }
      });
      res.on("error", () => resolve({ status: "error", reason: "read error" }));
    });
    req.on("timeout", () => req.destroy());
    req.on("error", () => resolve({ status: "error", reason: "CMS unreachable" }));
  });
}

async function doRefresh(parse: ParseFn, force: boolean): Promise<boolean> {
  const base = process.env.CMS_URL!.replace(/\/$/, "");
  const url = `${base}/api/site-content/articles?tenant=${encodeURIComponent(process.env.CMS_TENANT!)}`;
  const prev = store.snap;
  const res = await request(url, process.env.CMS_INGEST_TOKEN!, force ? null : (prev?.etag ?? null));
  if (res.status === "error") {
    logLimited(`refresh failed, keeping the previous version (${res.reason})`);
    return false;
  }
  if (res.status === 304) {
    if (prev) prev.at = Date.now();
    return true;
  }
  try {
    const articles = validate(res.body, parse);
    if (prev && articles.length < prev.articles.length / 2) {
      throw new Error(`only ${articles.length} articles against ${prev.articles.length} in the previous version`);
    }
    const body = res.body as { updatedAt?: unknown; version?: unknown };
    const etag = res.etag ?? (body.version != null ? `"${String(body.version)}"` : null);
    const next: Snapshot = {
      etag,
      updatedAt: typeof body.updatedAt === "string" ? body.updatedAt : null,
      articles,
      at: Date.now(),
    };
    const changed =
      !prev || prev.etag !== etag || JSON.stringify(prev.articles) !== JSON.stringify(articles) || force;
    store.snap = next;
    // news.ts has no persistent cache to clear: listArticles() is memoised per request only (React cache)
    if (changed) writeDisk(next);
    return true;
  } catch (error) {
    logLimited(`response rejected, keeping the previous version (${(error as Error).message})`);
    return false;
  }
}

/** CMS refresh. force=true ignores the ETag (used by /api/revalidate). Never throws. */
export function refreshCmsArticles(parse: ParseFn, force = false): Promise<boolean> {
  if (!cmsArticlesEnabled()) return Promise.resolve(false);
  if (store.inflight) {
    // a forced refresh cannot settle for one already in progress (it may predate the change)
    return force ? store.inflight.then(() => refreshCmsArticles(parse, true)) : store.inflight;
  }
  store.lastAttempt = Date.now();
  const run = doRefresh(parse, force)
    .catch((error: Error) => {
      logLimited(`unexpected error (${error.message})`);
      return false;
    })
    .finally(() => {
      store.inflight = null;
    });
  store.inflight = run;
  return run;
}

/**
 * Synchronous read: raw CMS articles (memory -> disk) or null (news.ts uses the .md files from the build).
 * May start a background refresh, never waits for it.
 */
export function cmsArticlesSync(parse: ParseFn): CmsRawArticle[] | null {
  if (!cmsArticlesEnabled()) return null;
  if (!store.snap && !store.diskTried) {
    store.diskTried = true;
    store.snap = loadDisk(parse);
  }
  const inBuild = process.env.NEXT_PHASE === "phase-production-build";
  if (!inBuild && !store.inflight) {
    const last = Math.max(store.snap?.at ?? 0, store.lastAttempt);
    if (Date.now() - last > STALE_MS) void refreshCmsArticles(parse, false);
  }
  return store.snap ? store.snap.articles : null;
}
