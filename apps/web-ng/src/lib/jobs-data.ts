import { cache } from "react";
import { jobs as seedJobs, type Job } from "@/lib/jobs";
import { decodeHtmlEntities, getJobCard, listAllStoredJobs, listJobCards } from "@/lib/job-store";
import { countEmployerHistory, hasEmployerHistory, setEmployerHistory } from "@/lib/employers";

export type { Job };

/**
 * Soft-expire target for the HTML ISR (home / detail).
 * The cards live in the in-memory cache of job-store (mtime + 60s TTL):
 * do not use `unstable_cache` for the full list: with thousands of jobs the payload
 * exceeds Next's 2MB Data Cache limit and an empty `[]` entry stays "stuck" forever
 * (revalidation cannot overwrite it).
 */
export const JOBS_DATA_REVALIDATE_SECONDS = 120;

function resolveJobs(stored: Job[]): Job[] {
  if (stored.length > 0) return stored;
  // In production (ISR build or runtime) never mask the absence of data
  // with demo jobs: it once led to publishing home and `/jobs` with the seeds.
  if (process.env.NODE_ENV === "production") {
    return [];
  }
  return seedJobs;
}

/** Records the job history per employer (employer pages with hysteresis, see employers.ts). */
async function withEmployerHistory(jobs: Job[]): Promise<Job[]> {
  if (!hasEmployerHistory(jobs)) {
    const stored = await listAllStoredJobs();
    setEmployerHistory(
      jobs,
      countEmployerHistory(
        stored.map((job) => ({
          company: decodeHtmlEntities(job.company),
          status: job.status,
          lastSeenAt: job.lastSeenAt,
          updatedAt: job.updatedAt,
        })),
      ),
    );
  }
  return jobs;
}

export const getJobs = cache(async (): Promise<Job[]> => {
  const stored = await listJobCards();
  return withEmployerHistory(resolveJobs(stored));
});

export const getJob = cache(
  async (
    slug: string,
  ): Promise<{
    job: Job;
    expired: boolean;
    canonicalSlug?: string;
    closure?: { at: number; kind: "deadline" | "gone" } | null;
  } | null> => {
    // Prefer the in-memory index (avoids filesystem access on the hot path).
    const jobs = await getJobs();
    const active = jobs.find((job) => job.slug === slug);
    if (active) return { job: active, expired: false };

    const stored = await getJobCard(slug);
    if (stored) return stored;
    if (process.env.NODE_ENV === "production") {
      return null;
    }
    const seed = seedJobs.find((job) => job.slug === slug);
    if (!seed) return null;
    return { job: seed, expired: false };
  },
);

export async function getJobSlugs(): Promise<string[]> {
  const jobs = await getJobs();
  return jobs.map((job) => job.slug);
}
