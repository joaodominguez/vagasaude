import Link from "@/components/site-link";
import { CalendarClock, MapPin, Building2 } from "lucide-react";
import { exercisePath, exerciseStatus, isProbablyClosed, STATUS_LABEL, type Exercise } from "@/lib/recruitment";
import { formatDate } from "@/lib/format";
import { stateShort } from "@/lib/locative";

export function deadlineText(exercise: Exercise, now: number = Date.now()): string {
  if (exercise.closesAt) return `Closes ${formatDate(`${exercise.closesAt}T12:00:00+01:00`)}`;
  if (exercise.closesEstimate && exercise.closesPrecision === "relative") {
    const base = `Deadline stated as relative; estimated about ${formatDate(`${exercise.closesEstimate}T12:00:00+01:00`)}`;
    return isProbablyClosed(exercise, now) ? `${base} (probably closed)` : base;
  }
  return "Deadline not stated";
}

export function statusClass(status: ReturnType<typeof exerciseStatus>) {
  if (status === "closing_soon") return "tag tag-deadline";
  if (status === "open") return "tag tag-primary";
  if (status === "announced") return "tag";
  return "tag tag-danger";
}

export function ExerciseCard({ exercise }: { exercise: Exercise }) {
  const status = exerciseStatus(exercise);
  return (
    <article className="content-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className={statusClass(status)}>{STATUS_LABEL[status]}</span>
        <span className="tag">{exercise.level === "federal" ? "Federal" : "State"}</span>
        {exercise.adDate && <span className="text-xs text-muted">Advert: {formatDate(`${exercise.adDate}T12:00:00+01:00`)}</span>}
      </div>
      <h3 className="mt-3 text-lg font-extrabold leading-snug tracking-[-0.02em]">
        <Link href={exercisePath(exercise.slug)} className="hover:text-primary">
          {exercise.title}
        </Link>
      </h3>
      <dl className="mt-3 grid gap-1.5 text-sm text-muted">
        <div className="flex items-start gap-2">
          <Building2 size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          <dd>{exercise.organisation}</dd>
        </div>
        {exercise.state && (
          <div className="flex items-start gap-2">
            <MapPin size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
            <dd>{stateShort(exercise.state)}</dd>
          </div>
        )}
        <div className="flex items-start gap-2">
          <CalendarClock size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          <dd>{deadlineText(exercise)}</dd>
        </div>
      </dl>
      <p className="mt-3 text-sm leading-6">{exercise.positions ?? ""}</p>
      <Link href={exercisePath(exercise.slug)} className="mt-3 inline-flex text-sm font-bold text-primary hover:underline">
        Read the summary and official link →
      </Link>
    </article>
  );
}
