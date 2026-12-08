import { NextResponse, type NextRequest } from "next/server";

/**
 * Closed jobs older than 7 days respond 410, but with the SAME page a visitor sees on a closed job
 * (site header, footer, "This job has closed" notice, similar jobs), not a separate page.
 *
 * Next.js ignores the status of a proxy rewrite: the proxy asks the app itself for the page
 * (127.0.0.1:PORT, with the GONE_RENDER_HEADER header so it does not come back here) and returns it
 * with status 410. RSC requests pass through unchanged. If the internal page fails, the light
 * `fallbackHtml` page is used (never a 500).
 */
export const GONE_RENDER_HEADER = "x-gone-render";

const TTL_MS = 10 * 60_000;
const MAX_ENTRIES = 300;
const KEY = Symbol.for("medjobs.goneHtmlCache");

type Cache = Map<string, { html: string; at: number }>;

function cache(): Cache {
  const g = globalThis as unknown as Record<symbol, Cache | undefined>;
  return (g[KEY] ??= new Map());
}

export function isInternalGoneRender(request: NextRequest): boolean {
  return request.headers.get(GONE_RENDER_HEADER) === "1";
}

export function isRscRequest(request: NextRequest): boolean {
  return request.headers.has("rsc") || request.nextUrl.searchParams.has("_rsc");
}

function respond(html: string): NextResponse {
  return new NextResponse(html, {
    status: 410,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600",
      "X-Robots-Tag": "noindex",
    },
  });
}

async function renderInternal(pathname: string): Promise<string | null> {
  const port = process.env.PORT;
  if (!port) return null;
  const host = process.env.HOSTNAME && process.env.HOSTNAME !== "0.0.0.0" ? process.env.HOSTNAME : "127.0.0.1";
  try {
    const res = await fetch(`http://${host}:${port}${pathname}`, {
      headers: { [GONE_RENDER_HEADER]: "1", accept: "text/html" },
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });
    if (res.status !== 200) return null;
    const html = await res.text();
    return html.includes("</html>") ? html : null;
  } catch {
    return null;
  }
}

export async function goneResponse(pathname: string, fallbackHtml: string): Promise<NextResponse> {
  const store = cache();
  const now = Date.now();
  const hit = store.get(pathname);
  if (hit && now - hit.at < TTL_MS) return respond(hit.html);

  const html = await renderInternal(pathname);
  if (!html) return respond(fallbackHtml);
  if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value as string);
  store.set(pathname, { html, at: now });
  return respond(html);
}
