import { NextResponse, type NextRequest } from "next/server";

/**
 * C5 (04/12): as vagas encerradas há > 7 dias respondem 410, mas com a MESMA página que já vê quem chega a uma vaga
 * encerrada (cabeçalho, rodapé, «Vaga encerrada», vagas semelhantes, alertas), não com uma página solta.
 *
 * O Next.js ignora o status de um rewrite do proxy, por isso o proxy pede a página à própria app
 * (127.0.0.1:PORT, com o cabeçalho GONE_RENDER_HEADER para não voltar a entrar aqui) e devolve-a com 410.
 * Pedidos RSC (navegação interna) passam como estão: o router do cliente não espera HTML.
 * Se a página interna falhar, usa-se a página leve `fallbackHtml` (nunca um 500).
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

/** `renderPath`: página a gerar (por omissão a própria vaga; «/vaga-encerrada» para as que já não existem na base). */
export async function goneResponse(
  pathname: string,
  fallbackHtml: string,
  renderPath: string = pathname,
): Promise<NextResponse> {
  const store = cache();
  const now = Date.now();
  const hit = store.get(renderPath);
  if (hit && now - hit.at < TTL_MS) return respond(hit.html);

  const html = await renderInternal(renderPath);
  if (!html) return respond(fallbackHtml);
  if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value as string);
  store.set(renderPath, { html, at: now });
  return respond(html);
}
