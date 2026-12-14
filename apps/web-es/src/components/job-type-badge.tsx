import { classifyJob, JOB_TYPE_LABEL } from "@/lib/job-type";
import type { Job } from "@/lib/jobs";

/** Etiqueta de tipo (Convocatoria, Bolsa de empleo…). No se muestra para vacantes normales. */
export function JobTypeBadge({ job }: { job: Job }) {
  const type = classifyJob(job);
  if (type === "oferta") return null;
  return <span className="tag tag-accent">{JOB_TYPE_LABEL[type]}</span>;
}
