import type { Job } from "@/lib/jobs";

/**
 * Attributes of the apply links read by GoogleAnalyticsTracker, which
 * sends the GA4 "apply_click" event (click on "Apply").
 */
export function applyTrackingProps(job: Job, placement: string) {
  return {
    "data-apply": placement,
    "data-job-slug": job.slug,
    "data-job-company": job.company,
    "data-job-profession": job.profession,
    "data-job-district": job.district,
    "data-job-source": job.source ?? "",
  };
}
