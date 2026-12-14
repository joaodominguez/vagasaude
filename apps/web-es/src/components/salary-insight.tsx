import Link from "@/components/site-link";
import { CircleHelp } from "lucide-react";
import { CardIcon } from "@/components/card-icons";
import type { Job } from "@/lib/jobs";
import { announcedSalaryLabel } from "@/lib/job-display";
import { careerForProfession } from "@/lib/salary-tables";
import {
  formatEuro,
  formatEuroRange,
  getSalaryBenchmark,
} from "@/lib/salary-benchmarks";

type Props = {
  job: Pick<Job, "title" | "profession" | "sector" | "salary">;
  /** compact = línea corta (cards); full = bloque en la ficha */
  variant?: "full" | "compact";
  /** false: solo la retribución anunciada, sin la caja de referencia salarial. */
  showReference?: boolean;
};

export function SalaryInsight({ job, variant = "full", showReference = true }: Props) {
  const benchmark = getSalaryBenchmark(job.profession, job.title, job.sector);
  const announced = announcedSalaryLabel(job.salary) ?? (job.salary?.trim() || null);
  const career = careerForProfession(job.profession);

  if (variant === "compact") {
    if (!benchmark) return null;
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted">
        <CardIcon name="wallet" size={12} className="shrink-0 opacity-70" />
        <span>
          Referencia IMSS · desde {formatEuro(benchmark.low)}
          <span className="sr-only">
            {" "}
            al mes (sueldo tabular sin prestaciones) para {benchmark.label}
            {` (${formatEuroRange(benchmark.low, benchmark.high)})`}
          </span>
        </span>
      </span>
    );
  }

  return (
    <>
      {announced && (
        <div className="salary-announced">
          <span className="salary-announced-kicker">Sueldo indicado en la vacante</span>
          <span className="salary-announced-value">{announced}</span>
        </div>
      )}
      {benchmark && showReference && (
        <div className="salary-ref">
          <span className="salary-ref-kicker">Referencia salarial · no es de esta vacante</span>
          <span className="salary-ref-value">
            desde {formatEuro(benchmark.low)} <small>al mes (tabular)</small>
          </span>
          <p>
            {benchmark.label}
            <> · tabulador IMSS de {formatEuroRange(benchmark.low, benchmark.high)}</>
            . Sueldo tabular mensual, sin prestaciones.
          </p>
          <p className="salary-ref-source">
            <CircleHelp size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{benchmark.source}</span>
          </p>
          {career && (
            <Link href={`/salarios/${career.slug}`} prefetch={false}>
              Ver el tabulador completo
            </Link>
          )}
        </div>
      )}
    </>
  );
}
