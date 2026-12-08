import { appendFile } from "node:fs/promises";
import http from "node:http";
import https from "node:https";
import path from "node:path";

/**
 * J3 (mirror of job batches to the CMS): after the site saves a batch from /api/ingest, the SAME body (byte for byte) is
 * forwarded to the CMS (/api/site-jobs/ingest). Covers all writers (server scrapers, scrapers on a Mac through a tunnel,
 * manual runs). Awaited to keep batch order on both sides, with a time limit: the CMS never fails or
 * noticeably delays the response to the scraper. Enabled only with CMS_JOBS_MIRROR=1 + CMS_URL + CMS_TENANT + CMS_INGEST_TOKEN.
 * One JSON line per batch in DATA_DIR/cms-ingest.jsonl (site and CMS result) for comparison.
 */
const TIMEOUT_MS = 20_000;

type PostResult = { status: number | "error" | "timeout"; text: string };

function post(
  url: URL,
  body: string | Buffer,
  token: string,
  opts: { contentType?: string; timeoutMs?: number; maxText?: number } = {},
): Promise<PostResult> {
  const maxText = opts.maxText ?? 20_000;
  return new Promise((resolve) => {
    const mod = url.protocol === "https:" ? https : http;
    let done = false;
    const finish = (v: PostResult) => {
      if (!done) {
        done = true;
        resolve(v);
      }
    };
    const req = mod.request(
      url,
      {
        method: "POST",
        timeout: opts.timeoutMs ?? TIMEOUT_MS,
        headers: {
          "content-type": opts.contentType ?? "application/json",
          "content-length": Buffer.byteLength(body),
          authorization: `Bearer ${token}`,
        },
      },
      (res) => {
        let text = "";
        res.setEncoding("utf8");
        res.on("data", (c: string) => {
          if (text.length < maxText) text += c;
        });
        res.on("end", () => finish({ status: res.statusCode ?? 0, text }));
        res.on("error", () => finish({ status: "error", text: "" }));
      },
    );
    req.on("timeout", () => {
      req.destroy();
      finish({ status: "timeout", text: "" });
    });
    req.on("error", (e) => finish({ status: "error", text: e.message }));
    req.end(body);
  });
}

export async function mirrorIngestToCms(rawBody: string, source: string, siteResult: unknown) {
  const base = process.env.CMS_URL?.replace(/\/$/, "");
  const tenant = process.env.CMS_TENANT;
  const token = process.env.CMS_INGEST_TOKEN;
  if (process.env.CMS_JOBS_MIRROR !== "1" || !base || !tenant || !token) return;
  const started = Date.now();
  let status: PostResult["status"] = "error";
  let cms: unknown = null;
  try {
    const url = new URL(`${base}/api/site-jobs/ingest`);
    url.searchParams.set("tenant", tenant);
    const res = await post(url, rawBody, token);
    status = res.status;
    try {
      cms = JSON.parse(res.text);
    } catch {
      cms = res.text.slice(0, 300);
    }
    if (status !== 200) console.warn(`[cms-ingest] ${source}: CMS responded ${status}`);
  } catch (error) {
    console.warn(`[cms-ingest] ${source}: ${(error as Error).message}`);
  }
  await logCmsIngest({ at: new Date().toISOString(), source, status, ms: Date.now() - started, site: siteResult, cms });
}

/** One line per batch in DATA_DIR/cms-ingest.jsonl (not a jobs file). Optional log. */
async function logCmsIngest(line: Record<string, unknown>) {
  const dir = process.env.DATA_DIR;
  if (!dir) return;
  try {
    await appendFile(path.join(dir, "cms-ingest.jsonl"), JSON.stringify(line) + "\n", { mode: 0o640 });
  } catch {
    // optional log
  }
}

export type CmsProxyResult =
  | { kind: "unconfigured" }
  | { kind: "failed"; reason: string }
  | { kind: "response"; status: number; json: unknown };

/**
 * J6 (SITE_JOBS_READONLY=1): the site no longer writes jobs; /api/ingest becomes a proxy to the CMS.
 * Sends the received body (Buffer, byte for byte) to {CMS_URL}/api/site-jobs/ingest?tenant=… with Bearer CMS_INGEST_TOKEN
 * and returns the CMS status and JSON. Network failure/timeout/non-JSON response with 2xx = "failed" (the route answers 502).
 */
export async function proxyIngestToCms(rawBody: Buffer, contentType: string | null): Promise<CmsProxyResult> {
  const base = process.env.CMS_URL?.replace(/\/$/, "");
  const tenant = process.env.CMS_TENANT;
  const token = process.env.CMS_INGEST_TOKEN;
  if (!base || !tenant || !token) return { kind: "unconfigured" };
  let source = "?";
  try {
    const parsed = JSON.parse(rawBody.toString("utf8")) as { source?: unknown };
    if (typeof parsed.source === "string") source = parsed.source.trim() || "?";
  } catch {
    // invalid body: the CMS is the one that answers
  }
  const started = Date.now();
  const url = new URL(`${base}/api/site-jobs/ingest`);
  url.searchParams.set("tenant", tenant);
  const res = await post(url, rawBody, token, {
    contentType: contentType || "application/json",
    timeoutMs: 60_000,
    maxText: 20_000_000,
  });
  let json: unknown = null;
  let isJson = false;
  try {
    json = JSON.parse(res.text);
    isJson = true;
  } catch {
    json = res.text.slice(0, 300);
  }
  const ms = Date.now() - started;
  const logBase = { at: new Date().toISOString(), source, status: res.status, ms, mode: "proxy", site: null, cms: json };
  if (typeof res.status !== "number" || (res.status >= 200 && res.status < 300 && !isJson)) {
    console.warn(`[cms-ingest] proxy ${source}: failed (${res.status})`);
    await logCmsIngest(logBase);
    return { kind: "failed", reason: String(res.status) };
  }
  await logCmsIngest(logBase);
  return { kind: "response", status: res.status, json: isJson ? json : { error: "The CMS response was not JSON.", body: json } };
}
