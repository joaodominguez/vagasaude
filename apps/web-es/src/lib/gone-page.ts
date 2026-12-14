import { NextResponse, type NextRequest } from "next/server";

/**
 * C5 (04/12): las vacantes cerradas hace > 7 días responden 410, pero con la MISMA página que ya ve quien llega a una
 * vacante cerrada (cabecera, pie, «vacante cerrada», vacantes parecidas, alertas), no con una página suelta.
 *
 * Next.js ignora el status de un rewrite del proxy, así que el proxy pide la página a la propia app
 * (127.0.0.1:PORT, con la cabecera GONE_RENDER_HEADER para no volver a entrar aquí) y la devuelve con 410.
 * Peticiones RSC (navegación interna) pasan tal cual: el router del cliente no espera HTML.
 * Si la página interna falla, se usa la página ligera `fallbackHtml` (nunca un 500).
 */
export const GONE_RENDER_HEADER = "x-gone-render";

const TTL_MS = 10 * 60_000;
const MAX_ENTRIES = 300;
const KEY = Symbol.for("vacantes.goneHtmlCache");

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
