import fs from "node:fs";
import path from "node:path";
import { RECRUITMENT_SEED } from "@/data/recruitment-seed";
import { cmsRecruitmentFeed, mirrorRecruitmentToCms } from "@/lib/cms-recruitment";
import { isKnownDistrict } from "@/lib/categories";

/**
 * Recruitment exercises: aggregated adverts from public bodies (many posts in one notice).
 * They are Article pages and NEVER JobPostings. Rules (research report, section 7):
 *  - no exercise without an official link;
 *  - a relative deadline ("6 weeks from the advert date") is kept as text; `closesAt` is only set for an explicit date,
 *    `closesEstimate` is a clearly labelled estimate and never goes in structured data;
 *  - closed exercises are never deleted: they stay as archive pages with a "closed" banner.
 *
 * Sources: the seed in src/data/recruitment-seed.ts plus notices ingested from the scrapers
 * (POST /api/recruitment/ingest, stored in DATA_DIR/recruitment.json). With CMS_RECRUITMENT=1 the stored list is also sent to
 * the CMS and the pages read the CMS copy (see cms-recruitment.ts); recruitment.json stays the fallback.
 */

export type ExerciseStatus = "open" | "closing_soon" | "announced" | "closed";

export type Exercise = {
  slug: string;
  title: string;
  organisation: string;
  bodyType: string;
  level: "federal" | "state";
  /** Official state name (see taxonomies) or null when national. */
  state: string | null;
  /** ISO date of the advert, when known. */
  adDate: string | null;
  /** ISO date (YYYY-MM-DD) of an EXPLICIT closing date. */
  closesAt: string | null;
  closesPrecision: "exact" | "relative" | "unknown";
  /** The advert's own words about the deadline. */
  closingBasis: string | null;
  /** Estimated closing date for a relative deadline. Text only: never used as validThrough. */
  closesEstimate: string | null;
  positions: string | null;
  roles: string[];
  requirements: string[];
  applyMethod: "portal" | "form" | "email" | "paper" | "unknown";
  officialUrl: string;
  applyUrl: string | null;
  newsSources: Array<{ label: string; url: string }>;
  summary: string;
  /** Forces the status (e.g. closed because the portal says so, or announced with no portal). */
  statusOverride?: "closed" | "announced";
  lastVerified: string;
  origin: "seed" | "feed";
};

export const CLOSING_SOON_DAYS = 7;
const DAY_MS = 86_400_000;

function dataFile() {
  return path.join(process.env.DATA_DIR ?? path.join(process.cwd(), "data"), "recruitment.json");
}

/** Closing instant: end of the day (Africa/Lagos, UTC+1) of the explicit date. */
function endOfClosingDay(date: string): number {
  return Date.parse(`${date}T23:59:59+01:00`);
}

export function exerciseStatus(exercise: Exercise, now: number = Date.now()): ExerciseStatus {
  if (exercise.statusOverride) return exercise.statusOverride;
  if (exercise.closesAt) {
    const end = endOfClosingDay(exercise.closesAt);
    if (!Number.isNaN(end)) {
      if (now > end) return "closed";
      return end - now <= CLOSING_SOON_DAYS * DAY_MS ? "closing_soon" : "open";
    }
  }
  if (exercise.closesEstimate) {
    const end = endOfClosingDay(exercise.closesEstimate);
    if (!Number.isNaN(end) && now > end) return "closed";
  }
  return "open";
}

export const STATUS_LABEL: Record<ExerciseStatus, string> = {
  open: "Open",
  closing_soon: "Closing soon",
  announced: "Announced",
  closed: "Closed",
};

/** True when the exercise is shown as closed only because the estimated deadline passed. */
export function isProbablyClosed(exercise: Exercise, now: number = Date.now()): boolean {
  return (
    exerciseStatus(exercise, now) === "closed" &&
    !exercise.statusOverride &&
    !exercise.closesAt &&
    Boolean(exercise.closesEstimate)
  );
}

export function exercisePath(slug: string) {
  return `/recruitment/${slug}`;
}

function normUrl(url: string) {
  return url.trim().replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase();
}

function slugify(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

function readFeed(): Exercise[] {
  try {
    const raw = fs.readFileSync(dataFile(), "utf8");
    const parsed = JSON.parse(raw) as { exercises?: Exercise[] };
    return Array.isArray(parsed.exercises) ? parsed.exercises : [];
  } catch {
    return [];
  }
}

let cache: { key: string; list: Exercise[] } | null = null;

/** All exercises: seed merged with the feed (same official URL: feed fields win, the seed's news sources and override are kept). */
export function listExercises(): Exercise[] {
  const cms = cmsRecruitmentFeed();
  let key: string;
  if (cms) {
    key = `cms:${cms.version}`;
  } else {
    let mtime = 0;
    try {
      mtime = fs.statSync(dataFile()).mtimeMs;
    } catch {
      mtime = 0;
    }
    key = `file:${mtime}`;
  }
  if (cache && cache.key === key) return cache.list;
  const byUrl = new Map<string, Exercise>();
  for (const seed of RECRUITMENT_SEED) byUrl.set(normUrl(seed.officialUrl), seed);
  for (const feed of cms ? (cms.exercises as Exercise[]) : readFeed()) {
    const key = normUrl(feed.officialUrl);
    const seed = byUrl.get(key);
    if (seed) {
      byUrl.set(key, {
        ...seed,
        ...Object.fromEntries(Object.entries(feed).filter(([, value]) => value != null && value !== "" && !(Array.isArray(value) && value.length === 0))),
        slug: seed.slug,
        newsSources: seed.newsSources.length ? seed.newsSources : feed.newsSources,
        statusOverride: seed.statusOverride ?? feed.statusOverride,
        origin: "feed",
      } as Exercise);
    } else {
      byUrl.set(key, feed);
    }
  }
  const list = [...byUrl.values()];
  cache = { key, list };
  return list;
}

export function getExercise(slug: string): Exercise | null {
  return listExercises().find((exercise) => exercise.slug === slug) ?? null;
}

const STATUS_ORDER: Record<ExerciseStatus, number> = { closing_soon: 0, open: 1, announced: 2, closed: 3 };

/** Sorted for display: closing soon, open, announced, closed; then newest advert first. */
export function sortExercises(list: Exercise[], now: number = Date.now()): Exercise[] {
  return [...list].sort((a, b) => {
    const byStatus = STATUS_ORDER[exerciseStatus(a, now)] - STATUS_ORDER[exerciseStatus(b, now)];
    if (byStatus !== 0) return byStatus;
    return (b.adDate ?? "").localeCompare(a.adDate ?? "") || a.title.localeCompare(b.title, "en");
  });
}

/** ---- Ingest of notices (POST /api/recruitment/ingest) ---- */

type RawNotice = Record<string, unknown>;

function str(value: unknown, max = 600): string | null {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
}

function isoDate(value: unknown): string | null {
  const text = str(value, 40);
  return text && /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text)) ? text : null;
}

function strList(value: unknown, max = 40): string[] {
  return Array.isArray(value) ? value.map((item) => str(item, 300)).filter((item): item is string => Boolean(item)).slice(0, max) : [];
}

function httpsUrl(value: unknown): string | null {
  const text = str(value, 600);
  if (!text) return null;
  try {
    const url = new URL(text);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Removes emails and phone numbers (no personal data on the site). */
function scrub(text: string | null): string | null {
  if (!text) return text;
  return text
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email removed]")
    .replace(/(?:\+?234|\b0)[\s-]?[789]\d[\s-]?\d{3,4}[\s-]?\d{3,4}\b/g, "[phone removed]");
}

export function noticeToExercise(source: string, raw: RawNotice, now = new Date()): Exercise | null {
  const title = str(raw.title, 240);
  const officialUrl = httpsUrl(raw.official_url);
  const organisation = str(raw.organisation, 200);
  if (!title || !officialUrl || !organisation) return null; // no official link, no exercise
  const stateRaw = str(raw.state, 60);
  const state = stateRaw && isKnownDistrict(stateRaw) ? stateRaw : null;
  const closesAt = isoDate(raw.closes_at);
  const precisionRaw = str(raw.closes_at_precision, 20);
  const precision: Exercise["closesPrecision"] = closesAt ? "exact" : precisionRaw === "relative" ? "relative" : "unknown";
  const sourceId = str(raw.source_id, 120) ?? officialUrl;
  const applyMethodRaw = str(raw.apply_method, 20);
  const applyMethod = (["portal", "form", "email", "paper"] as const).find((m) => m === applyMethodRaw) ?? "unknown";
  const sourceName = str(raw.source_name, 120) ?? "Federal Character Commission";
  const sourceUrl = httpsUrl(raw.source_url) ?? "https://fcc.gov.ng/recruitment/";
  return {
    slug: slugify(`${organisation}-${sourceId.replace(/^https?:\/\/[^/]+\//, "")}`) || slugify(title),
    title,
    organisation,
    bodyType: "Federal body (advert on the Federal Character Commission page)",
    level: "federal",
    state,
    adDate: isoDate(raw.advert_date),
    closesAt,
    closesPrecision: precision,
    closingBasis: scrub(str(raw.closing_basis, 400)),
    closesEstimate: closesAt ? null : isoDate(raw.closes_at_estimate),
    positions: scrub(str(raw.positions_summary, 300)),
    roles: strList(raw.roles).map((role) => scrub(role) ?? role),
    requirements: strList(raw.requirements).map((item) => scrub(item) ?? item),
    applyMethod,
    officialUrl,
    applyUrl: httpsUrl(raw.apply_url),
    newsSources: [{ label: sourceName, url: sourceUrl }],
    summary: scrub(str(raw.summary, 1500)) ?? title,
    lastVerified: now.toISOString().slice(0, 10),
    origin: "feed",
  };
}

export async function ingestRecruitmentNotices(source: string, notices: unknown[]): Promise<{ created: number; updated: number; ignored: number }> {
  void source;
  const stored = readFeed();
  const byUrl = new Map(stored.map((e) => [normUrl(e.officialUrl), e] as const));
  let created = 0;
  let updated = 0;
  let ignored = 0;
  for (const raw of notices.slice(0, 500)) {
    const exercise = raw && typeof raw === "object" ? noticeToExercise(source, raw as RawNotice) : null;
    if (!exercise) {
      ignored += 1;
      continue;
    }
    const key = normUrl(exercise.officialUrl);
    const existing = byUrl.get(key);
    if (existing) {
      exercise.slug = existing.slug;
      updated += 1;
    } else {
      created += 1;
    }
    byUrl.set(key, exercise);
  }
  const dir = path.dirname(dataFile());
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${dataFile()}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ updatedAt: new Date().toISOString(), exercises: [...byUrl.values()] }, null, 2));
  fs.renameSync(tmp, dataFile());
  cache = null;
  await mirrorRecruitmentToCms([...byUrl.values()]);
  return { created, updated, ignored };
}
