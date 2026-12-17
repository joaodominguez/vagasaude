import {
  categoryPagePath,
  categoryTotalPages,
  filterJobsForCategory,
  isCategoryIndexable,
  listEligibleCategories,
} from "@/lib/categories";
import type { Job } from "@/lib/jobs";
import { getJobs } from "@/lib/jobs-data";
import { buildJobsMeta, jobLastmod, listSitemapJobs } from "@/lib/sitemap-jobs";
import { listNewOnSite, RECENT_PATH } from "@/lib/recent-jobs";
import { employerLastmod, listEmployers } from "@/lib/employers";
import { listEligibleOposiciones, listOposiciones } from "@/lib/oposiciones";
import {
  listArticles,
  listNewsCategories,
  newsCategoryPath,
  newsPagePath,
  newsPath,
  newsTotalPages,
} from "@/lib/news";
import { CAREERS } from "@/lib/salary-tables";
import { validLastmodMs } from "@/lib/lastmod";
import { SITE_URL } from "@/lib/seo";
import { readStrikes } from "@/lib/huelgas";

export const dynamic = "force-dynamic";

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function urlEntry(
  loc: string,
  lastmod: Date,
  changefreq: string,
  priority: string,
) {
  return `  <url>
    <loc>${escapeXml(loc)}</loc>
    <lastmod>${lastmod.toISOString()}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`;
}

/** Fecha de reserva de las páginas fijas (cambio real de contenido: 2026-11-04). */
const STATIC_PAGES_UPDATED = new Date("2026-11-04T00:00:00Z");

/** Publicación más reciente (no futura) de las ofertas; sin ninguna, la fecha de reserva. */
function newestPublished(jobs: Job[], fallback: Date): Date {
  const now = Date.now();
  let best = 0;
  for (const job of jobs) {
    const t = validLastmodMs(job.publishedAt, now);
    if (t != null && t <= now && t > best) best = t;
  }
  return best ? new Date(best) : fallback;
}

function xmlResponse(body: string) {
  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}

async function buildPagesSitemap() {
  // lastmod = última publicación real (no «ahora»): Google/Bing solo se fían del lastmod si refleja cambios.
  const jobs = await getJobs();
  const latest = newestPublished(jobs, STATIC_PAGES_UPDATED);
  const strikes = await readStrikes();
  const entries = [
    urlEntry(`${SITE_URL}/`, latest, "weekly", "1.0"),
    urlEntry(`${SITE_URL}/empleo`, latest, "daily", "0.9"),
    urlEntry(`${SITE_URL}${RECENT_PATH}`, latest, "hourly", "0.9"),
    urlEntry(`${SITE_URL}/alertas`, STATIC_PAGES_UPDATED, "weekly", "0.6"),
    urlEntry(`${SITE_URL}/huelgas`, strikes?.updatedAt ? new Date(strikes.updatedAt) : STATIC_PAGES_UPDATED, "daily", "0.6"),
    urlEntry(`${SITE_URL}/como-funciona`, STATIC_PAGES_UPDATED, "monthly", "0.5"),
    urlEntry(`${SITE_URL}/como-recopilamos-las-ofertas`, STATIC_PAGES_UPDATED, "monthly", "0.5"),
    urlEntry(`${SITE_URL}/datos`, latest, "daily", "0.7"),
    // C8 (04/12): directorio de bolsas (enlaces oficiales + ofertas abiertas por comunidad, cambia con el catálogo).
    urlEntry(`${SITE_URL}/bolsas-de-empleo`, latest, "weekly", "0.7"),
    urlEntry(`${SITE_URL}/privacidad`, STATIC_PAGES_UPDATED, "weekly", "0.6"),
    urlEntry(`${SITE_URL}/aviso-legal`, STATIC_PAGES_UPDATED, "monthly", "0.3"),
    urlEntry(`${SITE_URL}/quienes-somos`, STATIC_PAGES_UPDATED, "monthly", "0.5"),
    urlEntry(`${SITE_URL}/cookies`, STATIC_PAGES_UPDATED, "monthly", "0.3"),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join("\n")}
</urlset>
`;
}

async function buildJobsSitemap() {
  const now = new Date();
  // Solo ofertas activas, con plazo a más de 72 h y que seguirán activas dentro de 72 h
  // (lib/sitemap-jobs.ts): fuera del sitemap = fuera de la Indexing API y de IndexNow (que lo leen).
  const jobs = await listSitemapJobs();
  const entries = jobs.map((job) =>
    urlEntry(`${SITE_URL}/empleo/${job.slug}`, jobLastmod(job) ?? now, "daily", "0.8"),
  );
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join("\n")}
</urlset>
`;
}

/** H16: só os URLs novos das últimas 72 h (lib/recent-jobs.ts); os mesmos URLs continuam no jobs.xml. */
async function buildRecentJobsSitemap() {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const jobs = listNewOnSite(await listSitemapJobs());
  const entries = jobs.map((job) =>
    urlEntry(`${SITE_URL}/empleo/${job.slug}`, jobLastmod(job) ?? today, "daily", "0.8"),
  );
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join("\n")}
</urlset>
`;
}

async function buildCategoriesSitemap() {
  const now = new Date();
  const jobs = await getJobs();
  const categories = listEligibleCategories(jobs);
  const latestJob = jobs[0]?.publishedAt
    ? new Date(
        Math.min(Date.parse(jobs[0].publishedAt) || Date.now(), Date.now()),
      )
    : now;
  const entries = categories.flatMap((category) => {
    const categoryJobs = filterJobsForCategory(
      jobs,
      category.profession,
      category.district,
      category.province ?? null,
    );
    // Landing con menos de 5 ofertas: noindex (plan N2), por tanto fuera del sitemap.
    if (!isCategoryIndexable(categoryJobs.length)) return [];
    // Só a página 1 (2026-11-11): as /pagina-N continuam acessíveis e self-canonical, ligadas
    // pela paginação, mas fora do sitemap — eram mais de metade das entradas e gastavam rastreio.
    return Array.from(
      { length: Math.min(1, categoryTotalPages(categoryJobs.length)) },
      (_, index) =>
        urlEntry(
      `${SITE_URL}${categoryPagePath(category.path, index + 1)}`,
          latestJob,
          "daily",
          category.kind === "combo" ? "0.7" : "0.75",
        ),
    );
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join("\n")}
</urlset>
`;
}

async function buildOposicionesSitemap() {
  const now = new Date();
  const items = listOposiciones(await getJobs());
  // Hub solo con convocatorias; sub-landings solo con ≥1 (profesión) / ≥3 (comunidad).
  const paths = items.length
    ? ["/oposiciones", ...listEligibleOposiciones(items).map((ref) => ref.path)]
    : [];
  const latest = items[0]?.job.publishedAt
    ? new Date(Math.min(Date.parse(items[0].job.publishedAt) || Date.now(), Date.now()))
    : now;
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths
  .map((path) =>
    urlEntry(`${SITE_URL}${path}`, latest, "daily", path === "/oposiciones" ? "0.85" : "0.75"),
  )
  .join("\n")}
</urlset>
`;
}

/** Tablas salariales: cambian con las subidas retributivas (inicio de año). */
const SALARY_TABLES_UPDATED = new Date("2026-11-04T00:00:00Z");

function buildSalariesSitemap() {
  const paths = [
    "/salarios",
    "/salarios/simulador-sueldo-neto",
    ...CAREERS.map((career) => `/salarios/${career.slug}`),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((path) => urlEntry(`${SITE_URL}${path}`, SALARY_TABLES_UPDATED, "monthly", "0.7")).join("\n")}
</urlset>
`;
}

function buildNewsSitemap() {
  const articles = listArticles();
  const lastmodOf = (date: string) => new Date(`${date}T00:00:00Z`);
  const entries: string[] = [];
  if (articles.length > 0) {
    const newest = lastmodOf(articles[0].updated ?? articles[0].date);
    for (let page = 1; page <= newsTotalPages(articles.length); page++) {
      entries.push(urlEntry(`${SITE_URL}${newsPagePath(page)}`, newest, "daily", page === 1 ? "0.7" : "0.4"));
    }
    for (const category of listNewsCategories()) {
      const latest = articles.find((a) => a.category === category)!;
      entries.push(
        urlEntry(`${SITE_URL}${newsCategoryPath(category)}`, lastmodOf(latest.updated ?? latest.date), "weekly", "0.5"),
      );
    }
    for (const article of articles) {
      entries.push(
        urlEntry(`${SITE_URL}${newsPath(article.slug)}`, lastmodOf(article.updated ?? article.date), "monthly", "0.6"),
      );
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join("\n")}
</urlset>
`;
}

/** Páginas de empregador (/empresas e /empresas/[slug]); lastmod = vaga mais recente. */
async function buildEmployersSitemap() {
  const employers = listEmployers(await getJobs());
  const fallback = new Date("2026-11-09T00:00:00Z");
  const lastmods = employers.map((employer) => employerLastmod(employer, fallback));
  const newest = lastmods.reduce((a, b) => (b > a ? b : a), fallback);
  const entries = [
    urlEntry(`${SITE_URL}/empresas`, newest, "daily", "0.7"),
    ...employers.map((employer, i) => urlEntry(`${SITE_URL}${employer.path}`, lastmods[i], "daily", "0.7")),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join("\n")}
</urlset>
`;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ segment: string }> },
) {
  const { segment } = await context.params;
  if (segment === "pages.xml") {
    return xmlResponse(await buildPagesSitemap());
  }
  if (segment === "empresas.xml") {
    return xmlResponse(await buildEmployersSitemap());
  }
  if (segment === "jobs.xml") {
    return xmlResponse(await buildJobsSitemap());
  }
  if (segment === "jobs-recientes.xml") {
    return xmlResponse(await buildRecentJobsSitemap());
  }
  if (segment === "jobs-meta.json") {
    // Cola de la Indexing API/IndexNow (tools/indexing_notify.py): las mismas ofertas del jobs.xml + metadatos.
    const jobs = await listSitemapJobs();
    return new Response(
      JSON.stringify({ generatedAt: new Date().toISOString(), jobs: buildJobsMeta(jobs, SITE_URL) }),
      {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex",
        },
      },
    );
  }
  if (segment === "categories.xml") {
    return xmlResponse(await buildCategoriesSitemap());
  }
  if (segment === "oposiciones.xml") {
    return xmlResponse(await buildOposicionesSitemap());
  }
  if (segment === "salarios.xml") {
    return xmlResponse(buildSalariesSitemap());
  }
  if (segment === "noticias.xml") {
    return xmlResponse(buildNewsSitemap());
  }
  return new Response("Not Found", { status: 404 });
}
