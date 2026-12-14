import { NextRequest, NextResponse } from "next/server";
import { goneResponse, isInternalGoneRender, isRscRequest } from "@/lib/gone-page";
import { isStaleExpiredSlug } from "@/lib/stale-expired";

// C5 (04/12): las vacantes cerradas hace > 7 días responden 410 con la página normal de la vacante cerrada (layout del
// sitio, vacantes parecidas; lib/gone-page.ts). Esta página ligera (sin JS) solo se usa si esa falla.
const GONE_LINKS: Array<[string, string]> = [
  ["/empleo/enfermeria", "Enfermería"],
  ["/empleo/medicina", "Medicina"],
  ["/empleo/fisioterapia", "Fisioterapia"],
  ["/empleo/farmacia", "Farmacia"],
  ["/empleo/tecnico-sanitario", "Técnico sanitario"],
];

const GONE_FALLBACK_HTML = `<!doctype html>
<html lang="es-MX">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Vacante cerrada | Empleo Salud</title>
<style>
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:#f8fafc;color:#0f172a}
header{border-bottom:1px solid #e2e8f0;background:#fff}
.wrap{max-width:640px;margin:0 auto;padding:0 20px}
.brand{display:inline-block;padding:16px 0;font-weight:800;font-size:1.15rem;color:#0f172a;text-decoration:none}
main{padding:9vh 0 12vh}
h1{font-size:1.6rem;margin:0 0 .6rem;letter-spacing:-.02em}
p{line-height:1.6;color:#475569;margin:0 0 1.2rem}
form{display:flex;gap:8px;margin:0 0 1.4rem}
input{flex:1;min-width:0;padding:.75rem 1rem;border:1px solid #cbd5e1;border-radius:12px;font:inherit;background:#fff}
button,.btn{padding:.75rem 1.1rem;border:0;border-radius:12px;background:#0f766e;color:#fff;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 1.6rem;padding:0;list-style:none}
.chips a{display:inline-block;padding:.5rem .9rem;border:1px solid #cbd5e1;border-radius:999px;color:#0f766e;text-decoration:none;font-weight:600;background:#fff}
.sec{background:transparent;color:#0f766e;border:1px solid #0f766e}
:focus-visible{outline:2px solid #0f766e;outline-offset:2px}
</style>
</head>
<body>
<header><div class="wrap"><a class="brand" href="/">Empleo Salud</a></div></header>
<main class="wrap">
<h1>Esta vacante ya ha cerrado</h1>
<p>La vacante que buscas ya no está disponible. Busca otras vacantes en salud:</p>
<form action="/empleo" method="get" role="search">
<input type="search" name="q" placeholder="Puesto, especialidad o ciudad" aria-label="Buscar vacantes">
<button type="submit">Buscar</button>
</form>
<ul class="chips">
${GONE_LINKS.map(([href, label]) => `<li><a href="${href}">${label}</a></li>`).join("")}
</ul>
<a class="btn" href="/empleo">Ver todas las vacantes</a> <a class="btn sec" href="/alertas">Crear alerta de empleo</a>
</main>
</body>
</html>`;

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/empleo/")) {
    // Solo /empleo/<slug> (una parte): las categorías profesión/estado tienen más partes o no son vacantes.
    const slug = pathname.slice("/empleo/".length).replace(/\/$/, "");
    if (
      slug &&
      !slug.includes("/") &&
      !isInternalGoneRender(request) &&
      !isRscRequest(request) &&
      isStaleExpiredSlug(slug)
    ) {
      return goneResponse(`/empleo/${slug}`, GONE_FALLBACK_HTML);
    }
    return NextResponse.next();
  }

  if (!pathname.startsWith("/admin")) {
    return NextResponse.next();
  }

  const expectedUser = process.env.ADMIN_USER;
  const expectedPassword = process.env.ADMIN_PASSWORD;

  if (!expectedUser || !expectedPassword) {
    if (process.env.NODE_ENV === "development") {
      return NextResponse.next();
    }
    return new NextResponse("Backoffice no disponible.", { status: 503 });
  }

  const authorization = request.headers.get("authorization");
  if (authorization?.startsWith("Basic ")) {
    try {
      const credentials = Buffer.from(authorization.slice(6), "base64").toString(
        "utf8",
      );
      const separator = credentials.indexOf(":");
      const user = credentials.slice(0, separator);
      const password = credentials.slice(separator + 1);

      if (
        separator > 0 &&
        user === expectedUser &&
        password === expectedPassword
      ) {
        return NextResponse.next();
      }
    } catch {
      // Responde con un nuevo desafío de autenticación.
    }
  }

  return new NextResponse("Autenticación necesaria.", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="Empleo Salud Backoffice", charset="UTF-8"',
      "Cache-Control": "no-store",
    },
  });
}

export const config = {
  matcher: ["/admin/:path*", "/empleo/:path*"],
};
