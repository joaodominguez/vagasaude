import type { Job } from "@/lib/jobs";
import { buildJobSintesi, type SintesiContext } from "@/lib/job-sintesi";

/**
 * "In summary": a short prose summary (who is advertising, similar jobs in the same area and with the same
 * employer). It sits after the description and "How to apply": at the top of the page it pushed the job
 * details down. Links are already in "Similar jobs" and in the side panel.
 */
export function JobSintesi({ job, context }: { job: Job; context?: SintesiContext }) {
  const sintesi = buildJobSintesi(job, context);
  if (!sintesi) return null;
  return (
    <section className="job-sintesi" aria-labelledby="job-sintesi">
      <h2 id="job-sintesi">In summary</h2>
      {sintesi.paragraphs.map((text) => (
        <p key={text}>{text}</p>
      ))}
    </section>
  );
}
