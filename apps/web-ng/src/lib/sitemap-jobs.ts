import type { Job } from "@/lib/jobs";
import { getJobs } from "@/lib/jobs-data";
import { dedupeBySlug, pickLastmod } from "@/lib/lastmod";
import { isSitemapJob } from "@/lib/indexable";
import { isLowValueSource } from "@/lib/index-policy";
import { isEvergreen } from "@/lib/job-display";

/**
 * Jobs in jobs.xml (and, by extension, the Indexing API and IndexNow, which read this sitemap).
 */
export async function listSitemapJobs(now: number = Date.now()): Promise<Job[]> {
  // One entry per slug: dedupe on the full set first (it is the card the page shows), then filter.
  return dedupeBySlug(await getJobs()).filter(
    (job) => isSitemapJob(job, now) && !isLowValueSource(job),
  );
}

/** lastmod di un'offerta: la pubblicazione; senza data valida, la 1a volta vista; mai «adesso». */
export function jobLastmod(job: Job, now: number = Date.now()): Date | null {
  // C14 (03/12): anúncio «sempre aberto» (C11 b) → a data em que entrou no site, a mesma do datePosted do JSON-LD.
  if (isEvergreen(job, now)) return pickLastmod([job.firstSeenAt, job.publishedAt], now);
  return pickLastmod([job.publishedAt, job.firstSeenAt], now);
}

/** Clinical professions (the most searched, and the ones that matter most for Google for Jobs). */
const CLINICAL_PROFESSIONS = new Set([
  "Doctors",
  "Nursing & Midwifery",
  "Pharmacy",
  "Medical Laboratory",
  "Radiography & Imaging",
  "Physiotherapy & Rehabilitation",
  "Community Health",
  "Dentistry",
  "Optometry",
  "Nutrition",
  "Mental Health & Psychology",
]);

export function isClinicalJob(job: Pick<Job, "profession">): boolean {
  return CLINICAL_PROFESSIONS.has(job.profession);
}

/** Staffing agencies: none tracked for Nigeria yet. */
const AGENCY_SOURCES = new Set<string>();

const normalizeKey = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Metadata for the Indexing API/IndexNow queue: only data already public on the page. siblings = number of
 * sitemap jobs with the same company+title+city (1 = unique); sourceCount = sitemap jobs from the same source;
 * sector = public/private/ngo; agency = staffing agency.
 */
export function buildJobsMeta(jobs: Job[], siteUrl: string, now: number = Date.now()) {
  const keyOf = (job: Job) =>
    `${normalizeKey(job.company)}|${normalizeKey(job.title)}|${normalizeKey(job.city)}`;
  const siblings = new Map<string, number>();
  const sources = new Map<string, number>();
  for (const job of jobs) {
    siblings.set(keyOf(job), (siblings.get(keyOf(job)) ?? 0) + 1);
    const source = job.source ?? "";
    sources.set(source, (sources.get(source) ?? 0) + 1);
  }
  return jobs.map((job) => ({
    url: `${siteUrl}/jobs/${job.slug}`,
    lastmod: (jobLastmod(job, now) ?? new Date(now)).toISOString(),
    publishedAt: job.publishedAt,
    firstSeenAt: job.firstSeenAt ?? null,
    lastSeenAt: job.lastSeenAt ?? null,
    expiresAt: job.expiresAt ?? null,
    source: job.source ?? "",
    profession: job.profession,
    district: job.district,
    sector: job.sector,
    clinical: isClinicalJob(job),
    agency: AGENCY_SOURCES.has(job.source ?? ""),
    siblings: siblings.get(keyOf(job)) ?? 1,
    sourceCount: sources.get(job.source ?? "") ?? 1,
  }));
}
