import { NextRequest, NextResponse } from "next/server";
import { goneResponse, isInternalGoneRender, isRscRequest } from "@/lib/gone-page";
import { isStaleExpiredSlug } from "@/lib/stale-expired";

// C5 (04/12): vagas encerradas há > 30 dias respondem 410 com a página normal de vaga encerrada (layout do site,
// vagas semelhantes; lib/gone-page.ts). Esta página leve (sem JS) só se usa se essa falhar.
const GONE_LINKS: Array<[string, string]> = [
  ["/vagas/enfermagem", "Enfermagem"],
  ["/vagas/medicina", "Medicina"],
  ["/vagas/farmacia", "Farmácia"],
  ["/vagas/fisioterapia", "Fisioterapia"],
  ["/vagas/lisboa", "Lisboa"],
  ["/vagas/porto", "Porto"],
];

const GONE_FALLBACK_HTML = `<!doctype html>
<html lang="pt-PT">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Vaga encerrada | VagaSaúde</title>
<style>
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:#f8fafc;color:#0f172a}
header{border-bottom:1px solid #e2e8f0;background:#fff}
.wrap{max-width:640px;margin:0 auto;padding:0 20px}
.brand{display:inline-block;padding:16px 0;font-weight:800;font-size:1.15rem;color:#0f172a;text-decoration:none}
main{padding:9vh 0 12vh}
h1{font-size:1.6rem;margin:0 0 .6rem;letter-spacing:-.02em}
p{line-height:1.6;color:#475569;margin:0 0 1.2rem}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 1.6rem;padding:0;list-style:none}
.chips a{display:inline-block;padding:.5rem .9rem;border:1px solid #cbd5e1;border-radius:999px;color:#0f766e;text-decoration:none;font-weight:600;background:#fff}
.btn{display:inline-block;padding:.75rem 1.1rem;border-radius:12px;background:#0f766e;color:#fff;font-weight:700;text-decoration:none}
</style>
</head>
<body>
<header><div class="wrap"><a class="brand" href="/">VagaSaúde</a></div></header>
<main class="wrap">
<h1>Esta vaga já terminou</h1>
<p>A vaga que procura já não está disponível. Veja outras vagas na saúde:</p>
<ul class="chips">
${GONE_LINKS.map(([href, label]) => `<li><a href="${href}">${label}</a></li>`).join("")}
</ul>
<a class="btn" href="/vagas">Ver todas as vagas</a>
</main>
</body>
</html>`;

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // URLs antigas do BEP partiam o slug com OE202607/0939.
  // Reescreve /vagas/...-OE202607/0939 → /vagas/...-oe202607-0939
  if (pathname.startsWith("/vagas/")) {
    // «pagina-1» de /vagas/hoje → URL base (308 aqui: o permanentRedirect() de páginas ISR pode duplicar o Location).
    if (/^\/vagas\/hoje\/pagina-0*1\/?$/.test(pathname)) {
      const url = request.nextUrl.clone();
      url.pathname = "/vagas/hoje";
      return NextResponse.redirect(url, 308);
    }
    const repaired = repairBepJobPath(pathname);
    if (repaired && repaired !== pathname) {
      const url = request.nextUrl.clone();
      url.pathname = repaired;
      return NextResponse.redirect(url, 308);
    }
    // C5: vagas encerradas há mais de 30 dias → 410 (lib/stale-expired.ts).
    const slug = pathname.slice("/vagas/".length).replace(/\/$/, "");
    if (
      slug &&
      !slug.includes("/") &&
      !isInternalGoneRender(request) &&
      !isRscRequest(request) &&
      isStaleExpiredSlug(slug)
    ) {
      return goneResponse(`/vagas/${slug}`, GONE_FALLBACK_HTML);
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
    return new NextResponse("Backoffice indisponível.", { status: 503 });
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
      // Responde com um novo desafio de autenticação.
    }
  }

  return new NextResponse("Autenticação necessária.", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="VagaSaúde Backoffice", charset="UTF-8"',
      "Cache-Control": "no-store",
    },
  });
}

function repairBepJobPath(pathname: string) {
  // /vagas/<slug-com-OEYYYYMM>/<nnnn>
  const match = pathname.match(
    /^(\/vagas\/.+?)(OE\d{6})\/(\d+)(\/)?$/i,
  );
  if (!match) return null;
  const [, prefix, code, num] = match;
  return `${prefix}${code}-${num}`.toLowerCase();
}

export const config = {
  matcher: ["/admin/:path*", "/vagas/:path*"],
};
