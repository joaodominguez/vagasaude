import { cache } from "react";
import type { Job } from "@/lib/jobs";
import { getJobs } from "@/lib/jobs-data";
import { categoryPath, isCategoryEligible } from "@/lib/categories";
import { CONTRACT_UNKNOWN, contractBucket } from "@/lib/contracts";
import { listEmployers } from "@/lib/employers";
import { parseAnnouncedSalary } from "@/lib/seo";

/**
 * Overview of the healthcare job market (/data page): aggregate numbers for the site's open jobs,
 * quotable by journalists, blogs and professionals. It uses the same list and the same rules as the
 * category and employer pages, so the numbers match across the site. Works with zero jobs too.
 */
export type PanoramaRow = {
  label: string;
  count: number;
  /** Share of the total (0-1). */
  share: number;
  /** Site page with these jobs (only if it exists and is eligible). */
  href: string | null;
};

const DAY_MS = 86_400_000;
/** Jobs without a state of their own (nationwide / remote) appear as "Nigeria". */
const NATIONAL = "Nigeria";

function tally(jobs: Job[], key: (job: Job) => string | null | undefined) {
  const counts = new Map<string, number>();
  for (const job of jobs) {
    const value = key(job)?.trim();
    if (!value) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en"));
}

function toRows(
  entries: Array<[string, number]>,
  total: number,
  hrefFor: (label: string) => string | null = () => null,
): PanoramaRow[] {
  return entries.map(([label, count]) => ({
    label,
    count,
    share: total ? count / total : 0,
    href: hrefFor(label),
  }));
}

export const getMarketPanorama = cache(async () => {
  const jobs = await getJobs();
  const total = jobs.length;
  const now = Date.now();

  const byState = toRows(
    tally(jobs, (job) => job.district),
    total,
    (state) => (isCategoryEligible(jobs, null, state) ? categoryPath(null, state) : null),
  ).map((row) =>
    row.label === NATIONAL ? { ...row, label: "Nigeria (nationwide or remote)" } : row,
  );
  const byProfession = toRows(
    tally(jobs, (job) => (job.profession === "Other" ? "Other areas" : job.profession)),
    total,
    (profession) =>
      profession !== "Other areas" && isCategoryEligible(jobs, profession, null)
        ? categoryPath(profession, null)
        : null,
  );
  const employers = listEmployers(jobs);
  const topEmployers: PanoramaRow[] = employers.slice(0, 15).map((employer) => ({
    label: employer.name,
    count: employer.jobs.length,
    share: total ? employer.jobs.length / total : 0,
    href: employer.path,
  }));
  const bySector = toRows(tally(jobs, (job) => job.sector), total);
  const byContract = toRows(
    tally(jobs, (job) => {
      const bucket = contractBucket(job.contract);
      return bucket === CONTRACT_UNKNOWN ? "Not specified" : bucket;
    }),
    total,
  );

  const withSalary = jobs.filter((job) => parseAnnouncedSalary(job.salary) != null).length;
  const lastWeek = jobs.filter((job) => {
    const published = Date.parse(job.publishedAt);
    return !Number.isNaN(published) && now - published <= 7 * DAY_MS && published <= now;
  }).length;
  const companies = new Set(
    jobs.map((job) => (job.company || "").trim().toLowerCase()).filter(Boolean),
  ).size;
  const sources = new Set(jobs.map((job) => job.source).filter(Boolean)).size;

  return {
    generatedAt: new Date(now),
    total,
    companies,
    employerPages: employers.length,
    states: byState.filter((row) => !row.label.startsWith(NATIONAL)).length,
    sources,
    lastWeek,
    withSalary,
    withSalaryShare: total ? withSalary / total : 0,
    byState,
    byProfession: byProfession.slice(0, 15),
    professions: byProfession.length,
    topEmployers,
    bySector,
    byContract,
  };
});
