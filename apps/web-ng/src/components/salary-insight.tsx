import Link from "@/components/site-link";
import type { Job } from "@/lib/jobs";

type Props = {
  job: Pick<Job, "title" | "profession" | "sector" | "salary"> & {
    description?: string;
    requirements?: string[];
  };
};

/** CONMESS / CONHESS salary grade in the advert, e.g. "CONMESS 04", "CONHESS 9". */
const GRADE_RE = /CON(MESS|HESS)\s*0?\d{1,2}/i;

/**
 * Job page: (1) the salary printed in the advert, if any (green);
 * (2) if the title, description or requirements name a CONMESS/CONHESS grade, a link to the
 * salary tables. No benchmarks and no estimates: we only show what the employer published.
 */
export function SalaryInsight({ job }: Props) {
  const announced = job.salary?.trim() || null;
  const text = [job.title, job.description ?? "", ...(job.requirements ?? [])].join("\n");
  const mentionsGrade = GRADE_RE.test(text);

  if (!announced && !mentionsGrade) return null;

  return (
    <div className="grid gap-3">
      {announced ? (
        <div className="salary-announced">
          <span className="salary-announced-kicker">Salary stated in the advert</span>
          <span className="salary-announced-value">{announced}</span>
        </div>
      ) : null}
      {mentionsGrade ? (
        <Link href="/salaries" className="text-sm font-bold text-primary hover:underline">
          See the CONMESS/CONHESS salary tables →
        </Link>
      ) : null}
    </div>
  );
}
