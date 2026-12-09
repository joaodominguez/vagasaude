/**
 * Enrichment of the employer pages (/employers/[slug]): type of organisation, state, official
 * "careers / vacancies" link, archive of recently closed jobs and upcoming deadlines.
 * Everything derives from the jobs and the known sources: no invented data.
 */
import { cache } from "react";
import type { Job } from "@/lib/jobs";
import { toCategorySlug } from "@/lib/categories";
import { displayTitle } from "@/lib/display-title";
import { daysUntilDeadline } from "@/lib/job-display";
import { decodeHtmlEntities, listAllStoredJobs } from "@/lib/job-store";
import { JOB_TYPE_LABEL, type JobType } from "@/lib/job-type";
import { JOB_SOURCES } from "@/lib/sources";

export type EntityKind =
  | "TEACHING"
  | "FMC"
  | "GOVERNMENT"
  | "NGO"
  | "AGENCY"
  | "PRIVATE";

export type EntityType = { kind: EntityKind; short: string; label: string };

const TYPES: Record<EntityKind, EntityType> = {
  TEACHING: { kind: "TEACHING", short: "Teaching hospital", label: "Teaching hospital or university health service" },
  FMC: { kind: "FMC", short: "Federal medical centre", label: "Federal medical centre or federal specialist hospital" },
  GOVERNMENT: { kind: "GOVERNMENT", short: "Government", label: "Government ministry, agency or hospital board" },
  NGO: { kind: "NGO", short: "NGO", label: "NGO or international organisation" },
  AGENCY: { kind: "AGENCY", short: "Agency", label: "Recruitment agency" },
  PRIVATE: { kind: "PRIVATE", short: "Private", label: "Private healthcare provider" },
};

/** Type of organisation from the name and the sector (heuristic on common names). */
export function entityType(name: string, publicSector: boolean): EntityType {
  const n = name.toLowerCase();
  if (/recruitment\s+(?:agency|firm|consult)|staffing|headhunt|talent\s+(?:acquisition|solutions)/.test(n)) return TYPES.AGENCY;
  if (/foundation|international|\bngo\b|jhpiego|fhi\s?360|\birc\b|unicef|\bwho\b|world health|m[eé]decins|\bmsf\b|save the children|clinton health|\bpathfinder\b|\bpact\b|\bintrahealth\b/.test(n)) return TYPES.NGO;
  if (/teaching hospital|university|\b(?:uth|luth|uch|oauthc|aku?th|unth)\b|college of medicine/.test(n)) return TYPES.TEACHING;
  if (/federal medical cent(?:re|er)|\bfmc\b|federal neuro|national orthopaedic|national eye centre|federal teaching/.test(n)) return TYPES.FMC;
  if (publicSector || /ministry|agency|\bboard\b|commission|state hospital|general hospital|primary health care/.test(n)) return TYPES.GOVERNMENT;
  return TYPES.PRIVATE;
}

/** Main state (the most frequent) and number of states covered. */
export function employerRegions(jobs: Job[]) {
  const counts = new Map<string, number>();
  for (const job of jobs) if (job.district) counts.set(job.district, (counts.get(job.district) ?? 0) + 1);
  const list = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en"));
  return { main: list[0]?.[0] ?? null, count: list.length };
}

/** Sources that aggregate many employers: they are not the employer's own site. */
const AGGREGATOR_SOURCES = new Set(["reliefweb", "fcc-recruitment", "myjobmag", "fuzu", "jobberman"]);

/**
 * Official "careers / vacancies" page of the employer, when we know it from our sources
 * (only the employer's own sources, never aggregators). Otherwise null.
 */
export function officialJobsLink(jobs: Job[]): { url: string; label: string } | null {
  const counts = new Map<string, number>();
  for (const job of jobs) {
    const source = job.source?.toLowerCase();
    if (!source || AGGREGATOR_SOURCES.has(source)) continue;
    counts.set(source, (counts.get(source) ?? 0) + 1);
  }
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const meta = best ? JOB_SOURCES.find((s) => s.id === best) : null;
  if (!meta) return null;
  return {
    url: meta.url,
    label: meta.sector === "Public" ? "Vacancies on the official website" : "Careers on the official website",
  };
}

export type ArchiveItem = {
  slug: string;
  title: string;
  publishedAt: string | null;
  closedAt: string | null;
  kind: string;
};

export const ARCHIVE_DAYS = 120;
export const ARCHIVE_SHOWN = 12;

/** Recently closed jobs (same employer): title, dates and link only; never JobPosting. */
export const getEmployerArchive = cache(async (slug: string): Promise<{ items: ArchiveItem[]; total: number }> => {
  const stored = await listAllStoredJobs();
  const cutoff = Date.now() - ARCHIVE_DAYS * 86_400_000;
  const rows: Array<ArchiveItem & { sort: number }> = [];
  for (const job of stored) {
    if (job.status !== "expired") continue;
    if (toCategorySlug(decodeHtmlEntities(job.company || "")) !== slug) continue;
    // Only jobs whose deadline has really passed (or without a deadline, closed because the source stopped
    // returning them): a future deadline on a job withdrawn by the source is not an "expired job".
    const deadline = job.expiresAt ? Date.parse(job.expiresAt) : NaN;
    if (!Number.isNaN(deadline) && deadline > Date.now()) continue;
    const closed = Date.parse(job.expiresAt || job.lastSeenAt || job.updatedAt || "");
    if (Number.isNaN(closed) || closed < cutoff || closed > Date.now()) continue;
    const title = displayTitle(decodeHtmlEntities(job.title), {
      company: job.company,
      city: job.locationConcelho,
      district: job.locationDistrict,
    });
    const kind = JOB_TYPE_LABEL.job;
    rows.push({
      slug: job.slug,
      title,
      publishedAt: job.publishedAt,
      closedAt: job.expiresAt || job.lastSeenAt || job.updatedAt || null,
      kind,
      sort: closed,
    });
  }
  rows.sort((a, b) => b.sort - a.sort);
  return { items: rows.slice(0, ARCHIVE_SHOWN).map(({ sort: _s, ...item }) => item), total: rows.length };
});

/** Open jobs with a deadline within `days` days, nearest first. */
export function upcomingDeadlines(jobs: Job[], days = 30, now = Date.now()) {
  return jobs
    .filter((job) => {
      const left = daysUntilDeadline(job.expiresAt, now);
      return left !== null && left >= 0 && left <= days;
    })
    .sort((a, b) => Date.parse(a.expiresAt as string) - Date.parse(b.expiresAt as string));
}

/** Kept for compatibility: Nigerian adverts are single jobs, so there are no multi-post procedures. */
export function employerProcedures(_jobs: Job[]): Array<{ job: Job; type: JobType }> {
  return [];
}
