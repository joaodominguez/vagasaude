import Link from "@/components/site-link";
import type { Job } from "@/lib/jobs";
import { FavoriteButton } from "@/components/favorite-button";
import { JobIcon } from "@/components/profession-icon";
import { displayTitle } from "@/lib/display-title";
import {
  announcedSalaryLabel,
  contractBesideType,
  deadlineCountdownLabel,
  relativePublished,
  isEvergreen,
} from "@/lib/job-display";
import { extractSchedule, specialtyFromTitle } from "@/lib/job-facts";
import { isPublicJob } from "@/lib/job-type";

/** Job card: clean title, "Employer · Town · when", chips and (if present) the advertised salary. */
export function JobCard({ job }: { job: Job }) {
  const title = displayTitle(job.title, job);
  const contract = contractBesideType(job);
  const salary = announcedSalaryLabel(job.salary);
  const published = isEvergreen(job) ? "always open" : relativePublished(job.publishedAt);
  const deadline = deadlineCountdownLabel(job.expiresAt);
  const isPublic = isPublicJob(job);
  const schedule = extractSchedule(`${job.title}\n${job.description}`, job.contract);
  const shift = schedule && /shift|turni/i.test(schedule) ? "Shifts" : null;
  const specialty = specialtyFromTitle(job.title);
  const meta = [job.company, job.city, published].filter(Boolean).join(" · ");

  return (
    <Link href={`/jobs/${job.slug}`} className="job-card group">
      <span className="flex min-w-0 items-start gap-3">
        <JobIcon profession={job.profession} />
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-2">
            <span className="min-w-0">
              <span className="block break-words font-bold leading-snug tracking-[-0.02em] text-foreground group-hover:text-primary">
                {title}
              </span>
              <span className="mt-0.5 block break-words text-sm leading-snug text-muted">{meta}</span>
            </span>
            <FavoriteButton slug={job.slug} size={18} />
          </span>
          <span className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
            {isPublic ? (
              <span className="tag tag-public">Public</span>
            ) : (
              <span className="tag">{job.sector === "NGO & International" ? "NGO & International" : "Private"}</span>
            )}
            {shift && <span className="tag tag-primary">{shift}</span>}
            {!shift && specialty && <span className="tag tag-primary">{specialty}</span>}
            {contract && <span className="tag">{contract}</span>}
            {deadline && <span className="tag tag-deadline">{deadline}</span>}
            {salary && <span className="tag tag-salary">{salary}</span>}
          </span>
        </span>
      </span>
    </Link>
  );
}
