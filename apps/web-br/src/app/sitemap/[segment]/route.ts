import {
  categoryPagePath,
  categoryTotalPages,
  filterJobsForCategory,
  isCategoryIndexable,
  listEligibleCategories,
} from "@/lib/categories";
import { listEligibleCities } from "@/lib/cities";
import { listEligibleLocals } from "@/lib/local-landings";
import { listNewOnSite, RECENT_PATH } from "@/lib/recent-jobs";
import { listConcursos, listEligibleConcursos } from "@/lib/concursos-hub";
import type { Job } from "@/lib/jobs";
import { getJobs, getListingJobs } from "@/lib/jobs-data";
import { buildJobsMeta, jobLastmod, listSitemapJobs } from "@/lib/sitemap-jobs";
import { employerLastmod, listEmployers } from "@/lib/employers";
import { getSalaryObservations, listSalaryPages } from "@/lib/salary-observatory";
import {
  listArticles,
  listNewsCategories,
  newsCategoryPath,
  newsPagePath,
  newsPath,
  newsTotalPages,
} from "@/lib/news";
import { getDataPagesLastmod } from "@/lib/data-pages";
import { validLastmodMs } from "@/lib/lastmod";
import { STRIKES_CHECKED_AT } from "@/lib/greves";
import { SITE_URL } from "@/lib/seo";
import { CAREER_GUIDES, GUIDES_UPDATED, guidePath } from "@/lib/career-guides";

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

function xmlResponse(body: string) {
  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}

/** Última alteração de conteúdo das páginas estáticas; actualizar quando mudarem. */
const STATIC_PAGES_UPDATED = new Date("2026-10-01T00:00:00Z");

/** lastmod tem de reflectir mudanças reais; "agora" em cada pedido faz o Google ignorá-lo. */
function newestPublished(jobs: Job[], fallback: Date) {
  const now = Date.now();
  let newest = 0;
  for (const job of jobs) {
    const t = validLastmodMs(job.publishedAt, now);
    if (t != null && t <= now && t > newest) newest = t;
  }
  return newest ? new Date(newest) : fallback;
}

async function buildPagesSitemap() {
  const latestJob = newestPublished(await getJobs(), STATIC_PAGES_UPDATED);
  const dataPagesLastmod = await getDataPagesLastmod();
  const entries = [
    urlEntry(`${SITE_URL}/`, latestJob, "weekly", "1.0"),
    urlEntry(`${SITE_URL}/vagas`, latestJob, "daily", "0.9"),
    urlEntry(`${SITE_URL}${RECENT_PATH}`, latestJob, "hourly", "0.9"),
    urlEntry(`${SITE_URL}/alertas`, STATIC_PAGES_UPDATED, "weekly", "0.6"),
    urlEntry(`${SITE_URL}/como-funciona`, STATIC_PAGES_UPDATED, "monthly", "0.5"),
    urlEntry(`${SITE_URL}/como-recolhemos-as-vagas`, STATIC_PAGES_UPDATED, "monthly", "0.5"),
    urlEntry(`${SITE_URL}/contato`, STATIC_PAGES_UPDATED, "monthly", "0.4"),
    urlEntry(`${SITE_URL}/sobre-nos`, STATIC_PAGES_UPDATED, "monthly", "0.5"),
    urlEntry(`${SITE_URL}/dados`, latestJob, "daily", "0.7"),
    ...["empresas-que-mais-contratam", "escalas-12x36-saude", "vagas-pcd-saude"].map((slug) =>
      urlEntry(`${SITE_URL}/dados/${slug}`, dataPagesLastmod, "daily", "0.7"),
    ),
    // E14b: guias de carreira (lib/career-guides.ts); lastmod = última revisão do texto.
    ...CAREER_GUIDES.map((g) => urlEntry(`${SITE_URL}${guidePath(g)}`, new Date(`${GUIDES_UPDATED}T12:00:00Z`), "monthly", "0.7")),
    urlEntry(`${SITE_URL}/privacidade`, STATIC_PAGES_UPDATED, "weekly", "0.6"),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join("\n")}
</urlset>
`;
}

async function buildJobsSitemap() {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  // Só vagas publicadas, ativas, indexáveis e com prazo a mais de 72 h (lib/sitemap-jobs.ts):
  // fora do sitemap = fora da Indexing API e do IndexNow (que leem este sitemap).
  const jobs = await listSitemapJobs();
  const entries = jobs.map((job) =>
    urlEntry(`${SITE_URL}/vagas/${job.slug}`, jobLastmod(job) ?? today, "daily", "0.8"),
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
    urlEntry(`${SITE_URL}/vagas/${job.slug}`, jobLastmod(job) ?? today, "daily", "0.8"),
  );
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join("\n")}
</urlset>
`;
}

async function buildCategoriesSitemap() {
  const jobs = await getListingJobs();
  const categories = listEligibleCategories(jobs);
  const fallback = newestPublished(jobs, STATIC_PAGES_UPDATED);
  const entries = categories.flatMap((category) => {
    const categoryJobs = filterJobsForCategory(
      jobs,
      category.profession,
      category.district,
    );
    // Landing com menos de 5 vagas: noindex (plano N2), logo fora do sitemap.
    if (!isCategoryIndexable(categoryJobs.length)) return [];
    // Só a página 1 (2026-11-11): as /pagina-N continuam acessíveis e self-canonical, ligadas
    // pela paginação, mas fora do sitemap — eram mais de metade das entradas e gastavam rastreio.
    return Array.from(
      { length: Math.min(1, categoryTotalPages(categoryJobs.length)) },
      (_, index) =>
        urlEntry(
      `${SITE_URL}${categoryPagePath(category.path, index + 1)}`,
          newestPublished(
            filterJobsForCategory(jobs, category.profession, category.district),
            fallback,
          ),
          "daily",
          category.kind === "combo" ? "0.7" : "0.75",
        ),
    );
  });
  // Landings de cidade (/vagas/<estado>/<cidade>), com paginação self-canonical.
  for (const city of listEligibleCities(jobs)) {
    if (!isCategoryIndexable(city.jobs.length)) continue;
    const lastmod = newestPublished(city.jobs, fallback);
    for (let page = 1; page <= Math.min(1, categoryTotalPages(city.jobs.length)); page++) {
      entries.push(
        urlEntry(`${SITE_URL}${categoryPagePath(city.path, page)}`, lastmod, "daily", "0.6"),
      );
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join("\n")}
</urlset>
`;
}

/**
 * Landings profissão × cidade (/vagas/<estado>/<cidade>/<profissao>), só as com volume mínimo
 * (lib/local-landings.ts). lastmod = publicação da vaga mais recente de cada landing.
 */
async function buildLandingsSitemap() {
  const jobs = await getListingJobs();
  const fallback = newestPublished(jobs, STATIC_PAGES_UPDATED);
  const entries = listEligibleLocals(jobs).map((local) =>
    urlEntry(`${SITE_URL}${local.path}`, newestPublished(local.jobs, fallback), "daily", "0.7"),
  );
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join("\n")}
</urlset>
`;
}

async function buildConcursosSitemap() {
  const jobs = await getJobs();
  const items = listConcursos(jobs);
  const lastmod = newestPublished(
    items.map((item) => item.job),
    STATIC_PAGES_UPDATED,
  );
  const entries = items.length
    ? [
        urlEntry(`${SITE_URL}/concursos`, lastmod, "daily", "0.8"),
        ...listEligibleConcursos(items).map((ref) =>
          urlEntry(`${SITE_URL}${ref.path}`, lastmod, "daily", ref.district ? "0.6" : "0.7"),
        ),
      ]
    : [];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join("\n")}
</urlset>
`;
}

async function buildSalariesSitemap() {
  const observations = await getSalaryObservations();
  const newest = observations.reduce((latest, o) => (o.seenAt > latest ? o.seenAt : latest), "");
  const lastmod = newest ? new Date(newest) : STATIC_PAGES_UPDATED;
  const pages = await listSalaryPages();
  const entries = [
    urlEntry(`${SITE_URL}/salarios`, lastmod, "weekly", "0.7"),
    urlEntry(`${SITE_URL}/salarios/simulador-salario-liquido`, lastmod, "monthly", "0.6"),
    // /greves: lastmod próprio = data da última verificação das greves (lib/greves.ts).
    urlEntry(`${SITE_URL}/greves`, new Date(`${STRIKES_CHECKED_AT}T00:00:00Z`), "weekly", "0.6"),
    ...pages.map((page) =>
      urlEntry(`${SITE_URL}${page.path}`, lastmod, "weekly", page.district ? "0.6" : "0.7"),
    ),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join("\n")}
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
  const employers = listEmployers(await getListingJobs());
  const entries = [
    urlEntry(`${SITE_URL}/empresas`, newestPublished(await getListingJobs(), STATIC_PAGES_UPDATED), "daily", "0.7"),
    ...employers.map((employer) =>
      urlEntry(`${SITE_URL}${employer.path}`, employerLastmod(employer, STATIC_PAGES_UPDATED), "daily", "0.7"),
    ),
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
  if (segment === "jobs-recentes.xml") {
    return xmlResponse(await buildRecentJobsSitemap());
  }
  if (segment === "jobs-meta.json") {
    // Fila da Indexing API/IndexNow (tools/indexing_notify.py): mesmas vagas do jobs.xml + metadados.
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
  if (segment === "landings.xml") {
    return xmlResponse(await buildLandingsSitemap());
  }
  if (segment === "concursos.xml") {
    return xmlResponse(await buildConcursosSitemap());
  }
  if (segment === "salarios.xml") {
    return xmlResponse(await buildSalariesSitemap());
  }
  if (segment === "noticias.xml") {
    return xmlResponse(buildNewsSitemap());
  }
  return new Response("Not Found", { status: 404 });
}
