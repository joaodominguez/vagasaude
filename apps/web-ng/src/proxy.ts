import { NextRequest, NextResponse } from "next/server";

import { resolveCategoryFromSegments } from "@/lib/categories";
import { goneResponse, isInternalGoneRender, isRscRequest } from "@/lib/gone-page";
import { listGoneExpiredKeys, slugify } from "@/lib/job-store";

/**
 * A job closed for more than PRIVATE_GONE_DAYS (7) answers 410 with a normal site page (see lib/gone-page.ts),
 * so Google drops it. Any error falls through to the regular page.
 */
async function goneJobCheck(request: NextRequest) {
  const match = /^\/jobs\/([^/]+)\/?$/.exec(request.nextUrl.pathname);
  if (!match) return NextResponse.next();
  try {
    let slug = match[1];
    try {
      slug = decodeURIComponent(slug);
    } catch {
      return NextResponse.next();
    }
    if (resolveCategoryFromSegments(slug)) return NextResponse.next();
    if (isInternalGoneRender(request) || isRscRequest(request)) return NextResponse.next();
    const gone = await listGoneExpiredKeys();
    if (gone.has(slug) || gone.has(slugify(slug))) return goneResponse(request.nextUrl.pathname, GONE_FALLBACK_HTML);
    return NextResponse.next();
  } catch {
    return NextResponse.next();
  }
}

const GONE_LINKS: Array<[string, string]> = [
  ["/jobs/nursing-midwifery", "Nurses and midwives"],
  ["/jobs/doctors", "Doctors"],
  ["/jobs/pharmacy", "Pharmacists"],
  ["/jobs/lagos", "Lagos"],
  ["/jobs/federal-capital-territory", "Abuja (FCT)"],
  ["/recruitment", "Open recruitment"],
];

// Light page (no JS) for long-closed jobs: search, shortcuts and alerts, for people arriving from Google.
const GONE_FALLBACK_HTML = `<!doctype html>
<html lang="en-NG">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>This job is no longer available | MedJobs Nigeria</title>
<style>
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:#f7faf9;color:#10221d}
header{border-bottom:1px solid #e2e8f0;background:#fff}
.wrap{max-width:640px;margin:0 auto;padding:0 20px}
.brand{display:inline-block;padding:16px 0;font-weight:800;font-size:1.15rem;color:#10221d;text-decoration:none}
.brand span{color:#0f766e}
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
<header><div class="wrap"><a class="brand" href="/">Med<span>Jobs</span> Nigeria</a></div></header>
<main class="wrap">
<h1>This job is no longer available</h1>
<p>The advert closed some time ago. Search the open healthcare jobs and recruitment exercises:</p>
<form action="/jobs" method="get" role="search">
<input type="search" name="q" placeholder="Role, employer or city" aria-label="Search jobs">
<button type="submit">Search</button>
</form>
<ul class="chips">
${GONE_LINKS.map(([href, label]) => `<li><a href="${href}">${label}</a></li>`).join("")}
</ul>
<a class="btn" href="/jobs">All jobs</a> <a class="btn sec" href="/recruitment">Recruitment</a>
</main>
</body>
</html>`;


export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!pathname.startsWith("/admin")) {
    return goneJobCheck(request);
  }

  const expectedUser = process.env.ADMIN_USER;
  const expectedPassword = process.env.ADMIN_PASSWORD;

  if (!expectedUser || !expectedPassword) {
    if (process.env.NODE_ENV === "development") {
      return NextResponse.next();
    }
    return new NextResponse("Backoffice not available.", { status: 503 });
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
      // Falls through to a new authentication challenge.
    }
  }

  return new NextResponse("Authentication required.", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="MedJobs Nigeria Backoffice", charset="UTF-8"',
      "Cache-Control": "no-store",
    },
  });
}

export const config = {
  matcher: ["/admin/:path*", "/jobs/:slug"],
};
