/**
 * Presentation helpers for a job (page and card). Pure functions:
 * they never return "To be defined" or empty values.
 */
import type { Job } from "@/lib/jobs";
import { foldText } from "@/lib/display-title";
import { classifyJob, JOB_TYPE_LABEL } from "@/lib/job-type";
import { formatDate, formatNaira, LOCALE, TIME_ZONE } from "@/lib/format";
import { parseAnnouncedSalary } from "@/lib/seo";

const EMPTY_VALUES = new Set([
  "",
  "tbc",
  "tbd",
  "to be confirmed",
  "to be determined",
  "not stated",
  "not specified",
  "not available",
  "not applicable",
  "unspecified",
  "n/a",
  "n.a.",
  "na",
  "-",
  "\u2014",
]);

/** Useful value (not empty and not "Not specified"), or null. */
export function knownValue(value: string | null | undefined): string | null {
  const text = (value ?? "").trim();
  return EMPTY_VALUES.has(foldText(text)) ? null : text;
}

/** Contract type, only when known. */
export function knownContract(job: Pick<Job, "contract">): string | null {
  return knownValue(job.contract);
}

/**
 * Contract to show beside the job type: omitted when it repeats the same word, so there are
 * never two identical chips.
 */
export function contractBesideType(
  job: Pick<Job, "contract" | "title" | "description" | "sector" | "source">,
): string | null {
  const contract = knownContract(job);
  if (!contract) return null;
  const type = classifyJob(job);
  const a = foldText(contract).trim();
  const b = foldText(JOB_TYPE_LABEL[type]).trim();
  return a === b || b.includes(a) ? null : contract;
}

/** "today", "yesterday", "3 days ago", "2 months ago" (lower case, for composing sentences). */
export function relativePublished(publishedAt: string, now = Date.now()): string | null {
  const date = new Date(publishedAt);
  if (Number.isNaN(date.getTime())) return null;
  const days = Math.floor((now - date.getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return months === 1 ? "1 month ago" : `${months} months ago`;
  return `on ${formatDate(date)}`;
}

/** "Posted today" / "Posted 3 days ago" (or null if the date is invalid). */
export function publishedSentence(publishedAt: string): string | null {
  const rel = relativePublished(publishedAt);
  return rel ? `Posted ${rel}` : null;
}

/** "17 Nov 2026". */
export function shortDate(value: string | null | undefined): string | null {
  if (!value) return null;
  return formatDate(value) || null;
}

const DAY_MONTH_FMT = new Intl.DateTimeFormat(LOCALE, { timeZone: TIME_ZONE, day: "numeric", month: "short" });

/** "19 Nov" (no year, for short deadlines). */
function dayMonth(date: Date): string {
  return DAY_MONTH_FMT.format(date);
}

/**
 * Short deadline: "Closes 19 Nov" when the source gives a future date.
 * Shows nothing for past deadlines.
 */
export function deadlineLabel(
  expiresAt: string | null | undefined,
  now = Date.now(),
): string | null {
  if (!expiresAt) return null;
  const date = new Date(expiresAt);
  if (Number.isNaN(date.getTime())) return null;
  // Tolerance up to the end of the deadline day.
  if (date.getTime() + 86_400_000 < now) return null;
  return `Closes ${dayMonth(date)}`;
}

const DAY_FMT = new Intl.DateTimeFormat("sv-SE", { timeZone: TIME_ZONE });

/** Calendar day (Africa/Lagos) as a number of days since the epoch. */
function lagosDayNumber(time: number): number {
  const [y, m, d] = DAY_FMT.format(time).split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** Calendar days (Lagos) from today to the deadline: 0 = today, negative = past; null if no date. */
export function daysUntilDeadline(
  expiresAt: string | null | undefined,
  now = Date.now(),
): number | null {
  if (!expiresAt) return null;
  const time = Date.parse(expiresAt);
  if (Number.isNaN(time)) return null;
  return lagosDayNumber(time) - lagosDayNumber(now);
}

/**
 * Deadline with countdown: "Closes 27 Nov · in 5 days", "Closes today", "Closes tomorrow".
 * null for past or missing deadlines. The countdown only appears within 60 days.
 */
export function deadlineCountdownLabel(
  expiresAt: string | null | undefined,
  now = Date.now(),
): string | null {
  const days = daysUntilDeadline(expiresAt, now);
  if (days === null || days < 0) return null;
  if (days === 0) return "Closes today";
  if (days === 1) return "Closes tomorrow";
  const prefix = `Closes ${dayMonth(new Date(Date.parse(expiresAt as string)))}`;
  return days <= 60 ? `${prefix} · in ${days} days` : prefix;
}

const UNIT_LABEL = { MONTH: "/month", HOUR: "/hour", DAY: "/day", YEAR: "/year" } as const;

/** Salary stated in the advert, formatted ("₦250,000/month"); null if the job has none. */
export function announcedSalaryLabel(salary: string | null | undefined): string | null {
  const parsed = parseAnnouncedSalary(salary);
  if (!parsed) return null;
  const gross = /\bgross\b/i.test(salary ?? "");
  const unit = UNIT_LABEL[parsed.unitText] + (gross ? " (gross)" : "");
  if (parsed.minValue != null && parsed.maxValue != null) {
    return `${formatNaira(parsed.minValue)}\u2013${formatNaira(parsed.maxValue)}${unit}`;
  }
  if (parsed.value != null) return `${formatNaira(parsed.value)}${unit}`;
  return null;
}

function squash(text: string) {
  return foldText(text).replace(/[^a-z0-9]+/g, " ").trim();
}

/**
 * List items (requirements/duties) that add something to the description.
 * Returns [] when half or more is already in the description, or matches `exclude`.
 */
export function distinctItems(
  items: string[],
  description: string,
  exclude: string[] = [],
): string[] {
  const clean = items.map((item) => item.trim()).filter(Boolean);
  if (clean.length === 0) return [];
  const desc = squash(description);
  const excluded = new Set(exclude.map(squash));
  const fresh = clean.filter((item) => {
    const key = squash(item);
    if (!key || excluded.has(key)) return false;
    return !desc.includes(key);
  });
  return fresh.length * 2 > clean.length ? clean.filter((i) => !excluded.has(squash(i))) : [];
}

/**
 * Excerpt truncated by the source ("..." / "…" at the end): cuts at the last complete sentence
 * (or the last word, closing with "."). `truncated` says whether it was cut.
 */
export function trimTruncatedExcerpt(text: string): { text: string; truncated: boolean } {
  const trimmed = text.trim();
  if (!/(\.{3}|…)$/.test(trimmed)) return { text, truncated: false };
  const body = trimmed.replace(/(\.{3}|…)+$/, "").trimEnd();
  const lastStop = Math.max(body.lastIndexOf("."), body.lastIndexOf("!"), body.lastIndexOf("?"));
  if (lastStop > 0) return { text: body.slice(0, lastStop + 1), truncated: true };
  const lastSpace = body.lastIndexOf(" ");
  const cut = (lastSpace > 0 ? body.slice(0, lastSpace) : body).replace(/[,;:\s-]+$/, "");
  return { text: `${cut}.`, truncated: true };
}

/**
 * A job still open but posted more than 180 days ago ("always open" adverts).
 * Showing "posted" with the source date makes it look old; the page and the JSON-LD treat it as an
 * always-open advert (datePosted = first time seen on the site).
 */
export const EVERGREEN_DAYS = 180;
export function isEvergreen(job: { publishedAt: string }, now = Date.now()): boolean {
  const t = Date.parse(job.publishedAt);
  return !Number.isNaN(t) && now - t > EVERGREEN_DAYS * 86_400_000;
}
