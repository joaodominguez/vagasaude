import type { Job } from "@/lib/jobs";
import {
  districts as categoryDistricts,
  professions as taxonomyProfessions,
} from "@/lib/taxonomies";
import { inState } from "@/lib/locative";
import { absoluteUrl, SITE_NAME, truncateMeta } from "@/lib/seo";
import type { Metadata } from "next";

export const CATEGORY_MIN_JOBS = 3;
/**
 * Indexing: landing pages with 3-4 jobs stay reachable (200, internal links) but are noindex,follow and
 * left out of the sitemap. Thin landing pages tend to end up "Crawled - currently not indexed": fewer,
 * fuller pages concentrate the crawl. Below CATEGORY_MIN_JOBS the usual redirect applies.
 */
export const CATEGORY_INDEX_MIN_JOBS = 5;

export function isCategoryIndexable(count: number) {
  return count >= CATEGORY_INDEX_MIN_JOBS;
}

const PROFESSION_LABELS = [...taxonomyProfessions, "Other"] as const;

/** The 36 states + FCT valid for landing pages. */
export const CATEGORY_DISTRICTS = categoryDistricts;

function normalizeKey(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Explicit slugs for long labels (must match scrapers-ng PROFESSION_SLUGS). */
const SLUG_OVERRIDES: Record<string, string> = {
  Doctors: "doctors",
  "Nursing & Midwifery": "nursing-midwifery",
  "Physiotherapy & Rehabilitation": "physiotherapy-rehab",
  "Public Health & Programmes": "public-health-programmes",
  "Mental Health & Psychology": "mental-health-psychology",
  "Health Administration & Management": "health-admin-management",
  "Radiography & Imaging": "radiography-imaging",
};

export function toCategorySlug(label: string) {
  return SLUG_OVERRIDES[label] ?? normalizeKey(label);
}

const PROFESSION_BY_SLUG = new Map(
  PROFESSION_LABELS.map((label) => [toCategorySlug(label), label] as const),
);
const DISTRICT_BY_SLUG = new Map(
  CATEGORY_DISTRICTS.map((label) => [toCategorySlug(label), label] as const),
);

export function professionFromSlug(slug: string) {
  return PROFESSION_BY_SLUG.get(slug) ?? null;
}

export function districtFromSlug(slug: string) {
  return DISTRICT_BY_SLUG.get(slug) ?? null;
}

export function isKnownProfession(label: string) {
  return PROFESSION_BY_SLUG.has(toCategorySlug(label));
}

export function isKnownDistrict(label: string) {
  return DISTRICT_BY_SLUG.has(toCategorySlug(label));
}

export function isReservedCategorySlug(slug: string) {
  return PROFESSION_BY_SLUG.has(slug) || DISTRICT_BY_SLUG.has(slug);
}

export type CategoryKind = "profession" | "district" | "combo";

export type CategoryRef = {
  kind: CategoryKind;
  profession: string | null;
  district: string | null;
  path: string;
  title: string;
};

/** Jobs per landing page (HTML with thousands of cards exceeded Googlebot's 15 MB limit). */
export const CATEGORY_PAGE_SIZE = 50;

export function categoryTotalPages(count: number) {
  return Math.max(1, Math.ceil(count / CATEGORY_PAGE_SIZE));
}

/** Page 1 = base URL; the next ones at /page-N (self-canonical). */
export function categoryPagePath(path: string, page: number) {
  return page > 1 ? `${path}/page-${page}` : path;
}

/** "page-2" -> 2. Page 1 has no segment of its own (returns null). */
export function parseCategoryPageSegment(segment: string | undefined) {
  const match = segment?.match(/^page-(\d{1,4})$/);
  if (!match) return null;
  const page = Number(match[1]);
  return page >= 2 ? page : null;
}

/** "page-1" -> redirect to the landing base URL. */
export function isFirstPageSegment(segment: string | undefined) {
  return Boolean(segment && /^page-0*1$/.test(segment));
}

export function sliceCategoryPage<T>(jobs: T[], page: number) {
  const start = (page - 1) * CATEGORY_PAGE_SIZE;
  return jobs.slice(start, start + CATEGORY_PAGE_SIZE);
}

export function categoryPath(
  profession: string | null | undefined,
  district: string | null | undefined,
) {
  const p = profession ? toCategorySlug(profession) : null;
  // Only the 37 states have landings: "Nigeria" (nationwide/remote) would give /jobs/nigeria -> 404.
  const d = district && isKnownDistrict(district) ? toCategorySlug(district) : null;
  if (p && d) return `/jobs/${p}/${d}`;
  if (p) return `/jobs/${p}`;
  if (d) return `/jobs/${d}`;
  return "/jobs";
}

/** H1 / SEO title of the landing (profession, state or combination). */
export function categoryHeading(
  kind: CategoryKind,
  profession: string | null,
  district: string | null,
) {
  if (kind === "combo" && profession && district) {
    return `${profession} jobs ${inState(district)}`;
  }
  if (kind === "profession" && profession) {
    return `${profession} jobs in Nigeria`;
  }
  if (district) {
    return `Healthcare jobs ${inState(district)}`;
  }
  return "Healthcare jobs in Nigeria";
}

export function resolveCategoryFromSegments(
  a: string,
  b?: string,
): CategoryRef | null {
  if (b) {
    const profession = professionFromSlug(a);
    const district = districtFromSlug(b);
    if (!profession || !district) return null;
    return {
      kind: "combo",
      profession,
      district,
      path: categoryPath(profession, district),
      title: categoryHeading("combo", profession, district),
    };
  }

  const profession = professionFromSlug(a);
  if (profession) {
    return {
      kind: "profession",
      profession,
      district: null,
      path: categoryPath(profession, null),
      title: categoryHeading("profession", profession, null),
    };
  }

  const district = districtFromSlug(a);
  if (district) {
    return {
      kind: "district",
      profession: null,
      district,
      path: categoryPath(null, district),
      title: categoryHeading("district", null, district),
    };
  }

  return null;
}

export function filterJobsForCategory(
  jobs: Job[],
  profession: string | null,
  district: string | null,
) {
  return jobs.filter((job) => {
    if (profession && job.profession !== profession) return false;
    if (district && job.district !== district) return false;
    return true;
  });
}

export type CategoryStats = {
  jobs: Job[];
  count: number;
  topCompanies: Array<{ name: string; count: number }>;
  sectorCounts: Array<{ name: string; count: number }>;
  contractCounts: Array<{ name: string; count: number }>;
  districtCounts: Array<{ name: string; count: number }>;
  professionCounts: Array<{ name: string; count: number }>;
};

function topCounts(
  values: string[],
  limit = 5,
): Array<{ name: string; count: number }> {
  const map = new Map<string, number>();
  for (const value of values) {
    const key = value.trim() || "Other";
    map.set(key, (map.get(key) || 0) + 1);
  }
  return [...map.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort(
      (a, b) =>
        b.count - a.count || a.name.localeCompare(b.name, "en"),
    )
    .slice(0, limit);
}

export function buildCategoryStats(jobs: Job[]): CategoryStats {
  return {
    jobs,
    count: jobs.length,
    topCompanies: topCounts(
      jobs.map((job) => job.company),
      5,
    ),
    sectorCounts: topCounts(
      jobs.map((job) => job.sector),
      3,
    ),
    contractCounts: topCounts(
      jobs.map((job) => job.contract),
      4,
    ),
    districtCounts: topCounts(
      jobs.map((job) => job.district),
      8,
    ),
    professionCounts: topCounts(
      jobs.map((job) => job.profession),
      8,
    ),
  };
}

export function listEligibleCategories(jobs: Job[]): CategoryRef[] {
  const refs: CategoryRef[] = [];

  const professions = new Set(
    jobs.map((job) => job.profession).filter(isKnownProfession),
  );
  for (const profession of professions) {
    const subset = filterJobsForCategory(jobs, profession, null);
    if (subset.length < CATEGORY_MIN_JOBS) continue;
    refs.push({
      kind: "profession",
      profession,
      district: null,
      path: categoryPath(profession, null),
      title: categoryHeading("profession", profession, null),
    });
  }

  const districts = new Set(
    jobs.map((job) => job.district).filter(isKnownDistrict),
  );
  for (const district of districts) {
    const subset = filterJobsForCategory(jobs, null, district);
    if (subset.length < CATEGORY_MIN_JOBS) continue;
    refs.push({
      kind: "district",
      profession: null,
      district,
      path: categoryPath(null, district),
      title: categoryHeading("district", null, district),
    });
  }

  for (const profession of professions) {
    for (const district of districts) {
      const subset = filterJobsForCategory(jobs, profession, district);
      if (subset.length < CATEGORY_MIN_JOBS) continue;
      refs.push({
        kind: "combo",
        profession,
        district,
        path: categoryPath(profession, district),
        title: categoryHeading("combo", profession, district),
      });
    }
  }

  return refs
    .filter((ref) => {
      // Make sure the path resolves to a route (avoids 404 chips).
      const segments = ref.path.replace(/^\/jobs\//, "").split("/");
      return Boolean(resolveCategoryFromSegments(segments[0], segments[1]));
    })
    .sort((a, b) => a.path.localeCompare(b.path, "en"));
}

/** Chips for home/list: only categories with a real page, by volume. */
export function listCategoryChips(jobs: Job[], limit = 10): CategoryRef[] {
  return listEligibleCategories(jobs)
    .filter((item) => item.kind === "profession" || item.kind === "district")
    .map((item) => ({
      item,
      count: filterJobsForCategory(jobs, item.profession, item.district).length,
    }))
    .sort(
      (a, b) =>
        b.count - a.count || a.item.path.localeCompare(b.item.path, "en"),
    )
    .slice(0, limit)
    .map(({ item }) => item);
}

export function isCategoryEligible(
  jobs: Job[],
  profession: string | null,
  district: string | null,
) {
  return (
    filterJobsForCategory(jobs, profession, district).length >=
    CATEGORY_MIN_JOBS
  );
}

export function buildCategoryIntro(
  stats: CategoryStats,
  profession: string | null,
  district: string | null,
) {
  const where = district ? inState(district) : "in Nigeria";
  const what = profession
    ? `${profession.toLowerCase()} jobs`
    : "healthcare jobs";
  const companies = stats.topCompanies
    .slice(0, 3)
    .map((item) => item.name)
    .join(", ");
  const sectors = stats.sectorCounts
    .map((item) => `${item.count} in the ${item.name.toLowerCase()} sector`)
    .join(", ");
  const contracts = stats.contractCounts
    .slice(0, 3)
    .map((item) => item.name.toLowerCase())
    .join(", ");

  const focus =
    profession && district
      ? `This page lists ${profession.toLowerCase()} jobs ${where}, collected from public and private sources.`
      : profession
        ? `Here you will find ${what} across Nigeria, with filters for state and sector.`
        : `Here you will find ${what} ${where}, collected from hospitals, clinics, laboratories, NGOs and other employers.`;

  const employerLine = companies
    ? `Employers hiring right now include: ${companies}.`
    : `The jobs come from healthcare employers across Nigeria.`;

  const mixLine = sectors
    ? `There ${stats.count === 1 ? "is" : "are"} currently ${stats.count} open ${stats.count === 1 ? "job" : "jobs"}: ${sectors}.`
    : `There ${stats.count === 1 ? "is" : "are"} currently ${stats.count} open ${stats.count === 1 ? "job" : "jobs"}.`;

  const contractLine = contracts
    ? `The most common contract types are: ${contracts}.`
    : "";

  const cta =
    "Apply directly through the employer's own website or application instructions.";

  const text = [focus, mixLine, employerLine, contractLine, cta]
    .filter(Boolean)
    .join(" ");

  if (text.length <= 150 * 6) return text;
  return truncateMeta(text, 900);
}

/** How each profession appears in search queries ("... jobs"). */
const PROFESSION_SEARCH_PHRASE: Record<string, string> = {
  Doctors: "Doctor jobs",
  "Nursing & Midwifery": "Nursing jobs",
  Pharmacy: "Pharmacy jobs",
  "Medical Laboratory": "Medical laboratory jobs",
  "Radiography & Imaging": "Radiography jobs",
  "Physiotherapy & Rehabilitation": "Physiotherapy jobs",
  "Community Health": "Community health jobs",
  "Public Health & Programmes": "Public health jobs",
  Dentistry: "Dentistry jobs",
  Optometry: "Optometry jobs",
  Nutrition: "Nutrition and dietetics jobs",
  "Mental Health & Psychology": "Mental health jobs",
  "Health Administration & Management": "Health administration jobs",
  Other: "Healthcare jobs",
};

function professionSearchPhrase(profession: string) {
  return PROFESSION_SEARCH_PHRASE[profession] ?? `${profession} jobs`;
}

const FRESH_DAYS = 7;

function countRecent(jobs: Job[] | undefined) {
  if (!jobs) return 0;
  const cutoff = Date.now() - FRESH_DAYS * 24 * 60 * 60 * 1000;
  return jobs.filter((job) => {
    const t = Date.parse(job.publishedAt);
    return !Number.isNaN(t) && t >= cutoff;
  }).length;
}

function jobsCount(count: number) {
  return count === 1 ? "1 job" : `${count} jobs`;
}

export function buildCategoryMetadata(
  ref: CategoryRef,
  count: number,
  jobs?: Job[],
  page = 1,
): Metadata {
  const n = jobsCount(count);
  const baseTitle =
    ref.kind === "combo" && ref.profession && ref.district
      ? `${professionSearchPhrase(ref.profession)} ${inState(ref.district)}: ${n}`
      : ref.kind === "profession" && ref.profession
        ? `${professionSearchPhrase(ref.profession)} in Nigeria: ${n}`
        : `Healthcare jobs ${ref.district ? inState(ref.district) : "in Nigeria"}: ${n}`;
  const title = page > 1 ? `${baseTitle} - page ${page}` : baseTitle;
  const baseDescription = professionDistrictDescription(
    ref,
    count,
    countRecent(jobs),
  );
  const description = truncateMeta(
    page > 1 ? `Page ${page}. ${baseDescription}` : baseDescription,
    160,
  );
  const url = categoryPagePath(ref.path, page);

  return {
    title,
    description,
    alternates: { canonical: url },
    ...(isCategoryIndexable(count) ? {} : { robots: { index: false, follow: true } }),
    openGraph: {
      title,
      description,
      url,
      type: "website",
      siteName: SITE_NAME,
      locale: "en_NG",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

function professionDistrictDescription(
  ref: CategoryRef,
  count: number,
  recent: number,
) {
  const n = jobsCount(count);
  const fresh = recent > 0 ? ` ${recent} new in the last 7 days.` : "";
  if (ref.kind === "combo" && ref.district && ref.profession) {
    return `${n} for ${ref.profession} ${inState(ref.district)}, updated daily.${fresh} Hospitals, clinics and NGOs: apply on the employer's own site.`;
  }
  if (ref.kind === "profession") {
    return `${n} for ${ref.profession} in Nigeria, updated daily.${fresh} Public, private and NGO employers in one place: filter by state.`;
  }
  return `${n} in healthcare ${ref.district ? inState(ref.district) : "in Nigeria"}, updated daily.${fresh} Doctors, nurses, pharmacists, lab scientists and more.`;
}

/** `jobs` = jobs on the current page. */
export function buildItemListJsonLd(ref: CategoryRef, jobs: Job[], page = 1) {
  const offset = (page - 1) * CATEGORY_PAGE_SIZE;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: page > 1 ? `${ref.title} - page ${page}` : ref.title,
    url: absoluteUrl(categoryPagePath(ref.path, page)),
    numberOfItems: jobs.length,
    itemListElement: jobs.slice(0, CATEGORY_PAGE_SIZE).map((job, index) => ({
      "@type": "ListItem",
      position: offset + index + 1,
      url: absoluteUrl(`/jobs/${job.slug}`),
      name: job.title,
    })),
  };
}

export function relatedCategoryLinks(
  all: CategoryRef[],
  current: CategoryRef,
  limit = 6,
): CategoryRef[] {
  if (current.kind === "combo" && current.profession) {
    return all
      .filter(
        (item) =>
          item.kind === "combo" &&
          item.profession === current.profession &&
          item.path !== current.path,
      )
      .slice(0, limit);
  }
  if (current.kind === "profession") {
    return all
      .filter(
        (item) =>
          item.kind === "combo" && item.profession === current.profession,
      )
      .slice(0, limit);
  }
  if (current.kind === "district") {
    return all
      .filter(
        (item) => item.kind === "combo" && item.district === current.district,
      )
      .slice(0, limit);
  }
  return [];
}

export function siblingDistrictLinks(
  all: CategoryRef[],
  current: CategoryRef,
  limit = 6,
): CategoryRef[] {
  if (current.kind !== "combo" || !current.profession) return [];
  return all
    .filter(
      (item) =>
        item.kind === "combo" &&
        item.profession === current.profession &&
        item.path !== current.path,
    )
    .slice(0, limit);
}

/**
 * Destination for a landing page without enough jobs: the nearest eligible parent landing
 * (profession, then state), otherwise the general list. Never /jobs?... because it is
 * blocked in robots.txt.
 */
export function fallbackCategoryPath(
  jobs: Parameters<typeof isCategoryEligible>[0],
  profession: string | null | undefined,
  district: string | null | undefined,
) {
  if (profession && district) {
    if (isCategoryEligible(jobs, profession, null)) return categoryPath(profession, null);
    if (isCategoryEligible(jobs, null, district)) return categoryPath(null, district);
  }
  return "/jobs";
}
