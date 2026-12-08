import type { Job } from "@/lib/jobs";
import { MAX_JOB_AGE_DAYS, MAX_UNSEEN_DAYS } from "@/lib/job-store";

/**
 * Criterion for the jobs sitemap (jobs.xml): published jobs (getJobs) that will still be indexable
 * (active, no noindex) in 72 h. Google reads jobs.xml up to 1 day later (and the cache holds for 6 h):
 * an expired page is noindex ("noindex in a sitemap" in Search Console) and the Indexing API would
 * waste quota. Left out (and so also out of the Indexing API and IndexNow, which read this sitemap):
 *  - jobs with a deadline (expiresAt) within 72 h, including those already past it;
 *  - jobs without a deadline that the source has not returned for more than 7 days within 72 h
 *    (lastSeenAt TTL, same as isInactive in job-store) or published more than 1 year ago.
 * Shared by jobs.xml, jobs-meta.json, home and /jobs/today.
 */
export const SITEMAP_MARGIN_MS = 72 * 3_600_000;
const DAY_MS = 86_400_000;

export function isSitemapJob(
  job: Pick<Job, "expiresAt"> & Partial<Pick<Job, "publishedAt" | "lastSeenAt">>,
  now: number = Date.now(),
): boolean {
  const horizon = now + SITEMAP_MARGIN_MS;
  const lastSeen = job.lastSeenAt ? Date.parse(job.lastSeenAt) : Number.NaN;
  if (!Number.isNaN(lastSeen) && horizon - lastSeen > MAX_UNSEEN_DAYS * DAY_MS) return false;
  const deadline = job.expiresAt ? Date.parse(job.expiresAt) : Number.NaN;
  if (!Number.isNaN(deadline)) return deadline > horizon;
  const published = job.publishedAt ? Date.parse(job.publishedAt) : Number.NaN;
  return Number.isNaN(published) || horizon - published <= MAX_JOB_AGE_DAYS * DAY_MS;
}
