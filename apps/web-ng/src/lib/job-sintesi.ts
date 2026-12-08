/**
 * "At a glance" text of the job page: short sentences built only from the job's own fields.
 * No AI and no invented data: each sentence appears only if the data is there.
 * The shape of the sentences varies deterministically (hash of the slug), not at random.
 */
import type { Job } from "@/lib/jobs";
import { foldText } from "@/lib/display-title";
import { specialtyFromTitle } from "@/lib/job-facts";
import { inState } from "@/lib/locative";

export type JobSintesi = {
  /** Plain-text paragraphs (the first one is the summary of the job). */
  paragraphs: string[];
};

const AGENCY_RE = /recruitment\s+(?:agency|firm|consult)|staffing|talent\s+(?:acquisition|solutions)|headhunt/i;

function hash(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/** Number of posts, only if the title says so ("5 vacancies", "1 position"). */
export function seatsFromTitle(title: string): number | null {
  const m = /(?<![\d/.])\b(\d{1,3})\s+(?:posts?|positions?|vacanc(?:y|ies)|openings?)\b/i.exec(title);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 500 ? n : null;
}

/** Context data already computed by the page (real counts on the catalogue, short source name). */
export type SintesiContext = {
  sourceName?: string;
  /** Other open jobs in the same profession and state (this one excluded). */
  sameAreaCount?: number;
  /** Open jobs from the same employer (this one included). */
  employerCount?: number;
};

/** Employer name without a trailing "(recruitment agency)" tag: the name is enough once in the summary. */
function shortCompany(company: string | null | undefined): string {
  return (company ?? "").replace(/\s*\(recruitment agency\)\s*/i, " ").trim();
}

/**
 * Short summary: only what the chips and the data table do not already say: who posted what, how
 * many similar jobs there are in the same area/state and at the same employer, and (for agencies)
 * who runs the selection. Location, contract, hours, deadline, date and pay stay in the chips, the
 * table and the side panel.
 */
export function buildJobSintesi(job: Job, ctx: SintesiContext = {}): JobSintesi | null {
  const v = hash(job.slug);
  const company = shortCompany(job.company);
  if (!company) return null;
  const agency = AGENCY_RE.test(job.company ?? "");

  const seatsN = seatsFromTitle(job.title);
  const seats = seatsN ? (seatsN === 1 ? "1 post" : `${seatsN} posts`) : null;
  const specialty = specialtyFromTitle(job.title);
  const area = job.profession && job.profession !== "Other" ? `"${job.profession}"` : null;
  const tail =
    (seats ? ` for ${seats}` : "") +
    (area ? ` in the ${area} area` : "") +
    (specialty && area ? ` (${specialty})` : "");

  // 1) Who posted what.
  const form = v % 3;
  const first =
    form === 0
      ? `${company} has posted a job${tail}.`
      : form === 1
        ? `Job posted by ${company}${tail}.`
        : `${company} is looking for staff${area ? ` in the ${area} area` : ""}${seats ? `, for ${seats}` : ""}${specialty && area ? ` (${specialty})` : ""}.`;
  const sentences = [first];

  // 2) Real context from the catalogue: other jobs in the same area and from the same employer.
  const district = job.district?.trim() && !["tbc", "not specified"].includes(foldText(job.district)) ? job.district.trim() : null;
  const near = ctx.sameAreaCount ?? 0;
  const employerN = ctx.employerCount ?? 0;
  const parts: string[] = [];
  if (near > 0 && area) {
    const where = district ? inState(district) : "";
    const lead = where ? `${where.charAt(0).toUpperCase()}${where.slice(1)}, there` : "There";
    parts.push(`${lead} ${near === 1 ? "is 1 other open job" : `are ${near} other open jobs`} in the same area`);
  }
  if (employerN > 1) parts.push(`${company} has ${employerN} open jobs in total on MedJobs Nigeria`);
  if (parts.length) sentences.push(`${parts.join("; ")}.`);

  // 3) Agencies: who runs the selection (not written elsewhere).
  if (agency) sentences.push("The selection is run by the agency, which contacts suitable candidates directly.");

  return { paragraphs: [sentences.join(" ")] };
}
