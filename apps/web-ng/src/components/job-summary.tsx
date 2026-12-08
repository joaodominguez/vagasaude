import type { Job } from "@/lib/jobs";
import { knownContract, shortDate, deadlineLabel, isEvergreen } from "@/lib/job-display";
import {
  extractExperience,
  extractSchedule,
  extractVenue,
  jobFullText,
  locationLabel,
  sectorLabel,
} from "@/lib/job-facts";
import { isPublicJob } from "@/lib/job-type";

type Fact = { label: string; value: string };

/** Summary rows: only fields with a value; empty if fewer than 2. */
export function buildJobFacts(job: Job): Fact[] {
  const text = jobFullText(job);
  const deadline = deadlineLabel(job.expiresAt);
  const rows: [string, string | null][] = [
    ["Location", locationLabel(job)],
    ["Where you will work", extractVenue(text, job.company, isPublicJob(job))],
    ["Hours", extractSchedule(text, job.contract)],
    ["Contract", knownContract(job) && !/^(shifts?|turni|full[- ]?time|part[- ]?time)$/i.test(knownContract(job)!) ? knownContract(job) : null],
    ["Experience", extractExperience(text)],
    ["Sector", sectorLabel(job)],
    ["Closing date", deadline ? deadline.replace(/^Closes /, "") : null],
    ["Posted", isEvergreen(job) ? "Always open" : shortDate(job.publishedAt)],
  ];
  const facts = rows.flatMap(([label, value]) => (value ? [{ label, value }] : []));
  return facts.length >= 2 ? facts : [];
}

export function JobSummary({ job }: { job: Job }) {
  const facts = buildJobFacts(job);
  if (facts.length === 0) return null;
  return (
    <section aria-labelledby="job-summary">
      <h2 id="job-summary" className="sr-only">
        Summary
      </h2>
      <dl className="job-facts-grid">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt>{fact.label}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
