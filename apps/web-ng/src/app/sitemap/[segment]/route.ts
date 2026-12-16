import { STRIKES_CHECKED_AT } from "@/lib/strikes";
import {
  categoryPagePath,
  categoryTotalPages,
  filterJobsForCategory,
  isCategoryIndexable,
  listEligibleCategories,
} from "@/lib/categories";
import { getJobs } from "@/lib/jobs-data";
import { employerLastmod, listEmployers } from "@/lib/employers";
import { listExercises } from "@/lib/recruitment";
import { exercisePath } from "@/lib/recruitment";
import {
  listArticles,
  listNewsCategories,
  newsCategoryPath,
  newsPagePath,
  newsPath,
  newsTotalPages,
} from "@/lib/news";
import { SALARY_CHECKED_AT } from "@/lib/salary-data";
import { buildJobsMeta, jobLastmod, listSitemapJobs } from "@/lib/sitemap-jobs";
import { RECENT_PATH } from "@/lib/recent-jobs";
import { validLastmodMs } from "@/lib/lastmod";
import { SITE_URL } from "@/lib/seo";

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

/** Fallback date for fixed pages (real last modification of the content). */
const STATIC_PAGES_UPDATED = new Date("2026-11-12T00:00:00Z");

/** Most recent (non-future) publication among the jobs; with no jobs, the fallback date. */
function newestPublished(jobs: Array<{ publishedAt: string }>, fallback: Date): Date {
  const now = Date.now();
  let best = 0;
  for (const job of jobs) {
    const t = validLastmodMs(job.publishedAt, now);
    if (t != null && t <= now && t > best) best = t;
  }
  return best ? new Date(best) : fallback;
}

async function buildPagesSitemap() {
  // lastmod = last real publication (not "now"): Google/Bing trust lastmod only if it reflects real changes.
  const latest = newestPublished(await getJobs(), STATIC_PAGES_UPDATED);
  const entries = [
    urlEntry(`${SITE_URL}/`, latest, "weekly", "1.0"),
    urlEntry(`${SITE_URL}/jobs`, latest, "daily", "0.9"),
    urlEntry(`${SITE_URL}${RECENT_PATH}`, latest, "hourly", "0.9"),
    urlEntry(`${SITE_URL}/alerts`, STATIC_PAGES_UPDATED, "weekly", "0.6"),
    urlEntry(`${SITE_URL}/how-it-works`, STATIC_PAGES_UPDATED, "monthly", "0.5"),
    urlEntry(`${SITE_URL}/about`, STATIC_PAGES_UPDATED, "monthly", "0.5"),
    urlEntry(`${SITE_URL}/how-we-collect-jobs`, STATIC_PAGES_UPDATED, "monthly", "0.5"),
    urlEntry(`${SITE_URL}/data`, latest, "daily", "0.7"),
    urlEntry(`${SITE_URL}/privacy`, STATIC_PAGES_UPDATED, "weekly", "0.6"),
    urlEntry(`${SITE_URL}/terms`, STATIC_PAGES_UPDATED, "monthly", "0.3"),
    urlEntry(`${SITE_URL}/cookies`, STATIC_PAGES_UPDATED, "monthly", "0.3"),
    urlEntry(`${SITE_URL}/contact`, STATIC_PAGES_UPDATED, "monthly", "0.3"),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join("\n")}
</urlset>
`;
}

async function buildJobsSitemap() {
  const now = new Date();
  // Only active jobs, with a deadline beyond 72 h that will still be active in 72 h (lib/indexable.ts):
  // out of the sitemap = out of the Indexing API and IndexNow (which read it). Expired jobs leave here.
  const jobs = await listSitemapJobs();
  const entries = jobs.map((job) =>
    urlEntry(`${SITE_URL}/jobs/${job.slug}`, jobLastmod(job) ?? now, "daily", "0.8"),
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
    );
    // Landing with fewer than 5 jobs: noindex, so out of the sitemap.
    if (!isCategoryIndexable(categoryJobs.length)) return [];
    // Page 1 only: /page-N stay reachable and self-canonical, linked from the pagination,
    // but out of the sitemap (they would eat crawl budget).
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

async function buildRecruitmentSitemap() {
  const exercises = listExercises();
  const lastmods = exercises.map((e) => new Date(`${e.lastVerified}T00:00:00Z`));
  const newest = lastmods.reduce((a, b) => (b > a ? b : a), STATIC_PAGES_UPDATED);
  const entries = [
    urlEntry(`${SITE_URL}/recruitment`, newest, "daily", "0.85"),
    ...exercises.map((e, i) => urlEntry(`${SITE_URL}${exercisePath(e.slug)}`, lastmods[i], "daily", "0.75")),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join("\n")}
</urlset>
`;
}

function buildSalariesSitemap() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlEntry(`${SITE_URL}/salaries`, new Date(`${SALARY_CHECKED_AT}T00:00:00Z`), "monthly", "0.8")}
${urlEntry(`${SITE_URL}/strikes`, new Date(`${STRIKES_CHECKED_AT}T00:00:00Z`), "weekly", "0.7")}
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

/** Pagine azienda (/employers e /aziende/[slug]); lastmod = offerta piu recente. */
async function buildEmployersSitemap() {
  const employers = listEmployers(await getJobs());
  const fallback = new Date("2026-11-09T00:00:00Z");
  const lastmods = employers.map((employer) => employerLastmod(employer, fallback));
  const newest = lastmods.reduce((a, b) => (b > a ? b : a), fallback);
  const entries = [
    urlEntry(`${SITE_URL}/employers`, newest, "daily", "0.7"),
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
  if (segment === "employers.xml") {
    return xmlResponse(await buildEmployersSitemap());
  }
  if (segment === "jobs.xml") {
    return xmlResponse(await buildJobsSitemap());
  }
  if (segment === "jobs-meta.json") {
    // Queue for the Indexing API/IndexNow: the same jobs as jobs.xml plus metadata.
    const jobs = await listSitemapJobs();
    return new Response(
      JSON.stringify({
        generatedAt: new Date().toISOString(),
        jobs: buildJobsMeta(jobs, SITE_URL),
      }),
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
  if (segment === "recruitment.xml") {
    return xmlResponse(await buildRecruitmentSitemap());
  }
  if (segment === "salaries.xml") {
    return xmlResponse(buildSalariesSitemap());
  }
  if (segment === "news.xml") {
    return xmlResponse(buildNewsSitemap());
  }
  return new Response("Not Found", { status: 404 });
}
