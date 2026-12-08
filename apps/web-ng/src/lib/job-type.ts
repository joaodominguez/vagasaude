import type { Job } from "@/lib/jobs";
import { SOURCE_META } from "@/lib/sources";

/**
 * Job type. In Nigeria every ingested record is a single job (JobPosting). Aggregated adverts with many
 * posts ("recruitment exercises") live in a separate store (src/lib/recruitment.ts) and are NEVER JobPostings.
 */
export type JobType = "job";

export const JOB_TYPE_LABEL: Record<JobType, string> = {
  job: "Job vacancy",
};

/** Sources that publish only public-sector jobs even when the sector is not given. */
const PUBLIC_SOURCES = new Set<string>(["nohil"]);

export function isPublicJob(job: Pick<Job, "sector" | "source">) {
  if (job.sector === "Public") return true;
  const source = job.source?.toLowerCase();
  if (!source) return false;
  return PUBLIC_SOURCES.has(source) || SOURCE_META[source]?.sector === "Public";
}

export function classifyJob(_job: Pick<Job, "title" | "description" | "sector" | "source">): JobType {
  return "job";
}
