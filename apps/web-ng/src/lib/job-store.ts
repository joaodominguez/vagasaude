import { createHash } from "node:crypto";
import {
  assertJobsWritable,
  createJobRepository,
  siteJobsReadonly,
  type JobRepository,
  type JobsFile as StoredJobsFile,
} from "@/lib/job-repository";
import { CONTRACT_UNKNOWN } from "@/lib/contracts";
import { normalizeInlineLists } from "@/lib/format-job-text";
import { shortenJobTitle, tidyTitleEnd } from "@/lib/shorten-job-title";
import { cmsJobsEnabled, getCmsJobs } from "@/lib/cms-jobs";
import { NG_OTHER_HINTS, NG_PROFESSION_RULES } from "@/lib/nigeria-geo.generated";
import { expireLongUnseen } from "./unseen-expiry";

export type StoredJob = {
  id: string;
  slug: string;
  title: string;
  company: string;
  locationDistrict: string;
  locationConcelho: string | null;
  profession: string;
  specialty: string | null;
  sector: "public" | "private" | "ngo";
  contractType: string | null;
  description: string;
  requirements: string | null;
  salary: string | null;
  applicationUrl: string;
  source: string;
  sourceId: string;
  dedupeHash: string;
  status: "published" | "pending_review" | "hidden" | "expired" | "duplicate";
  reviewReason: string | null;
  publishedAt: string | null;
  expiresAt: string | null;
  /** Last time the source scraper returned this job. */
  lastSeenAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type JobCardData = {
  slug: string;
  title: string;
  company: string;
  district: string;
  city: string;
  sector: "Public" | "Private" | "NGO & International";
  contract: string;
  profession: string;
  publishedLabel: string;
  publishedAt: string;
  expiresAt?: string | null;
  lastSeenAt?: string | null;
  /** When the job entered the site (createdAt). Basis for alerts: many sources give only the day. */
  firstSeenAt?: string;
  source?: string;
  sourceId?: string;
  description: string;
  requirements: string[];
  responsibilities: string[];
  applicationUrl: string;
  salary?: string | null;
  featured?: boolean;
};

type JobsFile = StoredJobsFile<StoredJob>;

const SECTOR_LABEL: Record<StoredJob["sector"], JobCardData["sector"]> = {
  public: "Public",
  private: "Private",
  ngo: "NGO & International",
};

// Where the jobs are stored (jobs.json / jobs.db: see job-repository.ts and JOB_STORE).
let jobRepository: JobRepository<StoredJob> | null = null;

function repo() {
  jobRepository ??= createJobRepository<StoredJob>();
  return jobRepository;
}

function normalize(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeCompany(company: string) {
  const raw = normalize(company);
  // Aliases of known private groups (before the generic cleaning).
  const groups: Array<[string[], string]> = [
    [["evercare"], "evercare"],
    [["reddington"], "reddington"],
    [["cedarcrest"], "cedarcrest"],
    [["synlab"], "synlab"],
    [["fresenius"], "fresenius"],
  ];
  for (const [needles, canonical] of groups) {
    if (needles.some((needle) => raw.includes(needle))) return canonical;
  }
  return raw
    .replace(/\b(hospital|hospitals|clinic|clinics|medical centre|medical center|centre|center|institute|foundation|group)\b/g, " ")
    .replace(/\b(limited|ltd|plc|llc|inc|nig|nigeria|gte)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function makeDedupeHash(title: string, company: string, district: string) {
  return createHash("sha256")
    .update(
      `${normalize(title)}|${normalizeCompany(company)}|${normalize(district)}`,
    )
    .digest("hex");
}

// Generated from scrapers-ng/common/normalize.py (apps/web-ng/scripts/gen-ng-geo.py): keep the two in sync.
// First matching group wins: the order matters.
const PROFESSION_RULES: Array<[RegExp, string]> = NG_PROFESSION_RULES.map(([pattern, label]) => [
  new RegExp(pattern),
  label,
]);

export function guessProfession(title: string, fallback = "Other"): string {
  const t = normalize(title);
  for (const [pattern, label] of PROFESSION_RULES) {
    if (pattern.test(t)) return label;
  }
  if (NG_OTHER_HINTS.some((needle) => t.includes(needle))) return "Other";
  return fallback;
}


export function slugify(text: string) {
  return normalize(text).replace(/\s+/g, "-").replace(/-+/g, "-").slice(0, 80);
}

export function buildJobSlug(title: string, company: string, sourceId: string) {
  const base = `${slugify(title)}-${slugify(company)}-${slugify(sourceId)}`
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return base.slice(0, 100);
}

function slugNeedsRepair(slug: string) {
  // Slashes/spaces break the /jobs/[slug] route.
  return !slug || /[\/\\?#%\s]/.test(slug);
}

function publishedLabel(value: string | null) {
  if (!value) return "Recent";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recent";
  const diffDays = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  return date.toLocaleDateString("en-NG");
}

function isListItem(line: string) {
  return /^[-•*]\s+\S/.test(line) || /^\d+[.)]\s+\S/.test(line);
}

function cleanDescription(text: string) {
  const lines = normalizeInlineLists(text)
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line) => {
      if (!line) return true;
      if (line.startsWith(".") || line.includes("{") || line.includes("}")) {
        return false;
      }
      if (/^a document with/i.test(line)) return false;
      return true;
    });

  const compacted: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) {
      const prev = [...compacted].reverse().find((l) => l !== "") ?? "";
      const next = lines.slice(i + 1).find((l) => l !== "") ?? "";
      if (!prev || !next) continue;
      // Compact lists; no blank line between title/introduction and the list.
      if (isListItem(prev) && isListItem(next)) continue;
      if (!isListItem(prev) && isListItem(next)) continue;
      if (compacted[compacted.length - 1] === "") continue;
      compacted.push("");
      continue;
    }
    compacted.push(line);
  }

  return compacted.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function splitList(text: string | null): string[] {
  if (!text) return [];
  return cleanDescription(text)
    .split(/\n+/)
    .map((line) => line.replace(/^[-•*\d.)\s]+/, "").trim())
    .filter((line) => line.length > 8)
    .slice(0, 8);
}

const DAY_MS = 86_400_000;
/** Job published more than 1 year ago with no future deadline: considered closed. */
export const MAX_JOB_AGE_DAYS = 365;
/** Source that has not returned the job for 7 days (~28 failed runs): considered closed. */
export const MAX_UNSEEN_DAYS = 7;

/** "Posted 16/02/2023 15:15" and other dd/mm/yyyy dates. */
function parseLooseDate(value: string | null | undefined) {
  if (!value) return null;
  const direct = Date.parse(value);
  if (!Number.isNaN(direct)) return direct;
  const m = value.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return null;
  const t = Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  return Number.isNaN(t) ? null : t;
}

/**
 * Real publication date: the source's if valid and not in the future; otherwise the
 * first time we saw the job (createdAt). Never the request time.
 */
export function normalizePublishedAt(
  value: string | null | undefined,
  firstSeen: string,
) {
  const t = parseLooseDate(value);
  if (t == null || t > Date.now()) return firstSeen;
  return value && !Number.isNaN(Date.parse(value)) ? value : new Date(t).toISOString();
}

/**
 * Stable publication date. Some sources "republish" adverts and the source date
 * moves forward to today; the job is not new. The older of the source date and the
 * first time we saw it (createdAt) is used. If the source has an original date earlier than createdAt,
 * that one is kept; a date is never invented.
 */
export function stablePublishedAt(
  value: string | null | undefined,
  firstSeen: string,
) {
  const normalized = normalizePublishedAt(value, firstSeen);
  const published = parseLooseDate(normalized);
  const seen = parseLooseDate(firstSeen);
  return published != null && seen != null && seen < published ? firstSeen : normalized;
}

/** On re-ingestion of an existing job the publication date never moves forward (it can only go back). */
function ingestPublishedAt(
  incoming: string | null | undefined,
  existing: string | null | undefined,
  firstSeen: string,
) {
  const next = normalizePublishedAt(incoming || existing, firstSeen);
  if (!existing) return next;
  const kept = normalizePublishedAt(existing, firstSeen);
  const a = parseLooseDate(next);
  const b = parseLooseDate(kept);
  return a != null && b != null && b < a ? kept : next;
}

function isPastExpiry(job: StoredJob) {
  if (!job.expiresAt) return false;
  const expires = Date.parse(job.expiresAt);
  return !Number.isNaN(expires) && expires < Date.now();
}

/**
 * When a job closed/expired (ms) and how we know:
 *  - "deadline": the deadline (expiresAt) has passed;
 *  - "gone": the source no longer returns it (status expired / not seen for >7 days / older than 1 year).
 * null = not a date-based closure (e.g. a results notice, or a hidden/duplicate status).
 */
export function expiredClosure(job: StoredJob): { at: number; kind: "deadline" | "gone" } | null {
  if (job.status !== "published" && job.status !== "expired") return null;
  if (isClosedNoticeTitle(job.title)) return null;
  const expires = job.expiresAt ? Date.parse(job.expiresAt) : Number.NaN;
  if (!Number.isNaN(expires) && expires < Date.now()) return { at: expires, kind: "deadline" };
  const lastSeen = Date.parse(job.lastSeenAt || job.updatedAt || "");
  const times: number[] = [];
  if (!Number.isNaN(lastSeen)) times.push(lastSeen);
  if (!hasFutureExpiry(job)) {
    const published = parseLooseDate(normalizePublishedAt(job.publishedAt, job.createdAt));
    if (published != null && Date.now() - published > MAX_JOB_AGE_DAYS * DAY_MS) {
      times.push(published + MAX_JOB_AGE_DAYS * DAY_MS);
    }
  }
  if (times.length === 0) return null;
  return { at: Math.min(...times), kind: "gone" };
}

function hasFutureExpiry(job: StoredJob) {
  if (!job.expiresAt) return false;
  const expires = Date.parse(job.expiresAt);
  return !Number.isNaN(expires) && expires >= Date.now();
}

/** Published job that must no longer be served as open (lists, sitemap, JobPosting). */
function isInactive(job: StoredJob) {
  return isClosedNoticeTitle(job.title) || isInactiveByDate(job);
}

/** The part of isInactive that depends on the clock (deadline, last time seen, age). */
function isInactiveByDate(job: StoredJob) {
  const now = Date.now();
  const lastSeen = Date.parse(job.lastSeenAt || job.updatedAt || "");
  // Source deadline passed, but the source still publishes the job (seen <2 days ago):
  // it stays open; validThrough becomes last time seen + 30 days.
  const seenRecently = !Number.isNaN(lastSeen) && now - lastSeen < 2 * DAY_MS;
  if (isPastExpiry(job) && !seenRecently) return true;
  if (!Number.isNaN(lastSeen) && now - lastSeen > MAX_UNSEEN_DAYS * DAY_MS) {
    return true;
  }
  if (hasFutureExpiry(job)) return false;
  const published = parseLooseDate(normalizePublishedAt(job.publishedAt, job.createdAt));
  return published != null && now - published > MAX_JOB_AGE_DAYS * DAY_MS;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  nbsp: " ",
};

/**
 * Some sources send titles with HTML entities encoded twice
 * ("Nurse &amp;egrave;", "&#128226; NEW"). Decodes up to 2 levels.
 */
export function decodeHtmlEntities(text: string) {
  let out = text;
  for (let pass = 0; pass < 2 && /&(#\d+|#x[0-9a-f]+|[a-z]+);/i.test(out); pass += 1) {
    out = out.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (match, code: string) => {
      if (code[0] === "#") {
        const n = code[1] === "x" || code[1] === "X"
          ? parseInt(code.slice(2), 16)
          : parseInt(code.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : match;
      }
      return NAMED_ENTITIES[code.toLowerCase()] ?? match;
    });
  }
  return out;
}

/** Titles without emoji/pictograms. */
function cleanTitleText(text: string) {
  return decodeHtmlEntities(text)
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function toJobCard(job: StoredJob): JobCardData {
  const description = cleanDescription(job.description);
  const requirements = splitList(job.requirements);
  const descriptionLines = splitList(description);
  // With real requirements, "Responsibilities" only uses the 1st block of the
  // description (profile), so it does not mix with the "What we offer" section.
  const profileBlock = description.split(/\n\n+/)[0] || description;
  const responsibilitySource =
    requirements.length > 0 ? splitList(profileBlock) : descriptionLines;
  return {
    slug: job.slug,
    // Also when reading: jobs ingested before the fix still have entities like "&#243;".
    title: tidyTitleEnd(cleanTitleText(job.title)),
    company: decodeHtmlEntities(job.company),
    district: job.locationDistrict,
    city: job.locationConcelho || job.locationDistrict,
    sector: SECTOR_LABEL[job.sector],
    contract: job.contractType || CONTRACT_UNKNOWN,
    profession: job.profession,
    publishedLabel: publishedLabel(stablePublishedAt(job.publishedAt, job.createdAt)),
    publishedAt: stablePublishedAt(job.publishedAt, job.createdAt),
    firstSeenAt: job.createdAt,
    expiresAt: job.expiresAt,
    lastSeenAt: job.lastSeenAt || job.updatedAt,
    source: job.source,
    sourceId: job.sourceId,
    description,
    requirements:
      requirements.length > 0
        ? requirements
        : descriptionLines.slice(0, 4).length > 0
          ? descriptionLines.slice(0, 4)
          : ["See the details and apply on the employer's website."],
    responsibilities:
      responsibilitySource.slice(0, 5).length > 0
        ? responsibilitySource.slice(0, 5)
        : ["See the full description on the employer's page."],
    applicationUrl: job.applicationUrl,
    salary: job.salary,
  };
}

// In-memory cache of the file (2.5 MB+) so it is not re-read/parsed on every request.
// Invalidates itself when the mtime of jobs.json changes (scrape/admin).
let jobsCache: { mtimeMs: number; file: JobsFile } | null = null;

// Cards + index by slug derived from the file. Avoids toJobCard x N and linear scans
// on every SSR (detail/home/list). The soft TTL refreshes publishedLabel ("Today").
const CARDS_TTL_MS = 60_000;
type DerivedJobsCache = {
  mtimeMs: number;
  builtAt: number;
  /** Published without a closed-notice title (does not depend on the clock). */
  candidates: StoredJob[];
  /** Open when the cache was built (depends on the clock: deadlines, not seen for >7 days). */
  active: StoredJob[];
  cards: JobCardData[];
  bySlug: Map<string, StoredJob>;
  /** Republished copies: slug of the copy -> slug of the main job. */
  canonicalOf: Map<string, string>;
  /** Variants of the employer name -> name to show. */
  companyNames: Map<string, string>;
};
let derivedJobsCache: DerivedJobsCache | null = null;

function clearDerivedJobsCache() {
  derivedJobsCache = null;
}

/**
 * Queue for read-modify-write on jobs.json: two simultaneous ingests used to read the
 * same version and the second to write erased the first one's changes.
 */
let jobsFileQueue: Promise<unknown> = Promise.resolve();

function withJobsFileLock<T>(operation: string, task: () => Promise<T>): Promise<T> {
  // Read-only (J6): fail before reading/computing; the final guard is in job-repository (save) and writeJobsFile.
  try {
    assertJobsWritable(operation);
  } catch (error) {
    return Promise.reject(error);
  }
  const run = jobsFileQueue.then(task, task);
  jobsFileQueue = run.catch(() => undefined);
  return run;
}

/** Number of jobs in the last version read/written (for the writeJobsFile protection). */
let knownJobsCount = 0;

/**
 * Single point for reading the jobs. With CMS_JOBS=1 (+ CMS_URL, CMS_TENANT) they come from the CMS;
 * if the CMS has no data (neither in memory nor on disk) it falls back to jobs.json/jobs.db. Without the switch: files, as usual.
 * Writing (ingest and maintenance) uses readFileJobs(): it keeps reading and writing only the file.
 * With SITE_JOBS_READONLY=1 the file is the mirror written by the CMS: it is read as-is, without repairing or rewriting.
 */
async function readJobsSource(): Promise<{ file: JobsFile; version: number }> {
  if (cmsJobsEnabled()) {
    const cms = await getCmsJobs();
    // negative version: cannot coincide with a file mtime
    if (cms) return { file: cms.file as JobsFile, version: -cms.version };
  }
  const file = await readFileJobs();
  return { file, version: jobsCache?.mtimeMs ?? 0 };
}

async function readJobsFile(): Promise<JobsFile> {
  return (await readJobsSource()).file;
}

async function readFileJobs(): Promise<JobsFile> {
  try {
    const mtimeMs = await repo().version();
    if (jobsCache && jobsCache.mtimeMs === mtimeMs) {
      return jobsCache.file;
    }
    const parsed = await repo().load();
    const jobs = Array.isArray(parsed.jobs) ? parsed.jobs : [];
    knownJobsCount = jobs.length;
    // Read-only: neither repairs nor rewrites; jobs.json is the CMS mirror and is read as it is.
    const repaired = siteJobsReadonly() ? { jobs, changed: false } : repairJobSlugs(jobs);
    const file: JobsFile = {
      updatedAt: parsed.updatedAt,
      jobs: repaired.jobs,
    };
    if (repaired.changed) {
      file.updatedAt = new Date().toISOString();
      await writeJobsFile(file);
      return file;
    }
    jobsCache = { mtimeMs, file };
    clearDerivedJobsCache();
    return file;
  } catch (error) {
    // The file does not exist yet (first run): empty base.
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return { updatedAt: new Date(0).toISOString(), jobs: [] };
    }
    // Unreadable (e.g. read halfway through a write): never return empty, otherwise
    // the next ingest would write over it and erase the history.
    if (jobsCache) return jobsCache.file;
    throw new Error(`jobs.json illeggibile: ${(error as Error).message}`);
  }
}

function sameJobs(a: StoredJob[], b: StoredJob[]) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * Updates the relative labels ("Today", "3 days ago") as time passes. A job that
 * was already 7+ days old when the labels were computed (labelsAt) shows the fixed date, which
 * no longer changes: only the others are recomputed. Returns the same list if nothing changed.
 */
function refreshPublishedLabels(cards: JobCardData[], labelsAt: number) {
  let next: JobCardData[] | null = null;
  for (let i = 0; i < cards.length; i += 1) {
    const card = cards[i];
    const time = Date.parse(card.publishedAt);
    if (!Number.isNaN(time) && labelsAt - time >= 7 * DAY_MS) continue;
    const label = publishedLabel(card.publishedAt);
    if (label === card.publishedLabel) continue;
    next ??= cards.slice();
    next[i] = { ...card, publishedLabel: label };
  }
  return next ?? cards;
}

async function getDerivedJobsCache(): Promise<DerivedJobsCache> {
  const { file, version: mtimeMs } = await readJobsSource();
  const now = Date.now();
  if (derivedJobsCache && derivedJobsCache.mtimeMs === mtimeMs) {
    if (now - derivedJobsCache.builtAt < CARDS_TTL_MS) return derivedJobsCache;
    // Same data, only time has passed. If the open jobs are the same, it is enough to update the
    // "Today"/"Yesterday" labels (milliseconds) instead of rebuilding everything: the rebuild
    // blocked the app and slowed clicks every 60 s.
    const active = derivedJobsCache.candidates.filter((job) => !isInactiveByDate(job));
    if (sameJobs(active, derivedJobsCache.active)) {
      derivedJobsCache = {
        ...derivedJobsCache,
        builtAt: now,
        cards: refreshPublishedLabels(derivedJobsCache.cards, derivedJobsCache.builtAt),
      };
      return derivedJobsCache;
    }
  }

  // Long slugs truncated to 100 characters can collide between different jobs: on equal slugs
  // the best status wins (published > in review > expired > duplicate/hidden), so a
  // duplicate or expired copy does not hide the published job (before, the last one read won -> 404).
  const statusRank = (job: StoredJob) =>
    job.status === "published" ? 0 : job.status === "pending_review" ? 1 : job.status === "expired" ? 2 : 3;
  const bySlug = new Map<string, StoredJob>();
  const setBest = (key: string, job: StoredJob) => {
    const current = bySlug.get(key);
    if (!current || statusRank(job) < statusRank(current)) bySlug.set(key, job);
  };
  for (const job of file.jobs) {
    setBest(job.slug, job);
    const normalized = slugify(job.slug);
    if (normalized && normalized !== job.slug) setBest(normalized, job);
  }

  const candidates = file.jobs.filter(
    (job) => job.status === "published" && !isClosedNoticeTitle(job.title),
  );
  const active = candidates.filter((job) => !isInactiveByDate(job));
  const canonicalOf = findRepostings(active);
  const listed = active
    .filter((job) => !canonicalOf.has(job.slug))
    .map(toJobCard);
  const companyNames = buildCompanyDisplayNames(listed.map((card) => card.company));
  const cards = listed
    .map((card) => {
      const company = companyNames.get(card.company);
      return company ? { ...card, company } : card;
    })
    .sort((a, b) => {
      const byPublished = b.publishedAt.localeCompare(a.publishedAt);
      if (byPublished !== 0) return byPublished;
      return a.title.localeCompare(b.title, "en");
    });

  derivedJobsCache = {
    mtimeMs,
    builtAt: now,
    candidates,
    active,
    cards,
    bySlug,
    canonicalOf,
    companyNames,
  };
  return derivedJobsCache;
}

/** Legal suffixes and generic words ignored when merging variants of the employer name. */
const COMPANY_NAME_NOISE =
  /\b(limited|ltd|plc|llc|inc|nig|nigeria|gte|group|nigeria limited)\b/g;

function companyNameKey(name: string) {
  return normalize(name).replace(COMPANY_NAME_NOISE, " ").replace(/\s+/g, " ").trim();
}

/**
 * Variants of the same employer ("EXAMPLE LTD" / "Example Limited",
 * "Federal Medical Centre, Abeokuta" / "FMC Abeokuta") -> a single display name: the most used,
 * preferring one that is not all upper case. Returns original name -> name to show.
 */
function buildCompanyDisplayNames(companies: string[]) {
  const counts = new Map<string, number>();
  for (const name of companies) counts.set(name, (counts.get(name) ?? 0) + 1);
  const rank = (name: string) =>
    (name !== name.toUpperCase() ? 1_000_000 : 0) + (counts.get(name) ?? 0);
  const best = new Map<string, string>();
  for (const name of counts.keys()) {
    const key = companyNameKey(name);
    if (!key) continue;
    const current = best.get(key);
    if (!current || rank(name) > rank(current)) best.set(key, name);
  }
  const display = new Map<string, string>();
  for (const name of counts.keys()) {
    const preferred = best.get(companyNameKey(name));
    if (preferred && preferred !== name) display.set(name, preferred);
  }
  return display;
}

/**
 * Republications of the same job (same title, employer, place and description, different
 * IDs at the source). The oldest stays; the others leave lists/sitemap and
 * point their canonical to it. Returns slug of the copy -> slug of the main one.
 */
function findRepostings(active: StoredJob[]) {
  const groups = new Map<string, StoredJob[]>();
  for (const job of active) {
    const key = [
      normalize(job.title),
      normalize(job.company),
      normalize(job.locationConcelho || job.locationDistrict),
      normalize(job.description).slice(0, 400),
    ].join("|");
    const list = groups.get(key);
    if (list) list.push(job);
    else groups.set(key, [job]);
  }
  const canonicalOf = new Map<string, string>();
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const sorted = list
      .slice()
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.slug.localeCompare(b.slug));
    for (const copy of sorted.slice(1)) canonicalOf.set(copy.slug, sorted[0].slug);
  }
  return canonicalOf;
}

function repairJobSlugs(jobs: StoredJob[]) {
  let changed = false;
  const next = jobs.map((job) => {
    if (!slugNeedsRepair(job.slug)) return job;
    changed = true;
    return {
      ...job,
      slug: buildJobSlug(job.title, job.company, job.sourceId),
      updatedAt: new Date().toISOString(),
    };
  });
  return { jobs: next, changed };
}

async function writeJobsFile(file: JobsFile) {
  assertJobsWritable("writeJobsFile");
  // A write that leaves fewer than half of the jobs is almost certainly a bug
  // (e.g. base read as empty): refuse instead of erasing the history.
  if (knownJobsCount >= 100 && file.jobs.length < knownJobsCount / 2) {
    throw new Error(
      `Write of jobs.json refused: it would go from ${knownJobsCount} to ${file.jobs.length} jobs.`,
    );
  }
  // Daily copy + atomic write (see job-repository.ts).
  await repo().save(file);
  knownJobsCount = file.jobs.length;
  // Keep the cache consistent after the write (ingest/reclassify/repair).
  try {
    jobsCache = { mtimeMs: await repo().version(), file };
  } catch {
    jobsCache = null;
  }
  clearDerivedJobsCache();
}

export async function listAllStoredJobs() {
  const file = await readJobsFile();
  return file.jobs
    .slice()
    .sort((a, b) => {
      const aDate = a.updatedAt || a.publishedAt || a.createdAt;
      const bDate = b.updatedAt || b.publishedAt || b.createdAt;
      return bDate.localeCompare(aDate);
    });
}

/** Admin (read-only): full record by id, in any status, and the other entries
 * with the same dedupeHash (the same job in other sources / duplicates). */
export async function getStoredJobById(id: string) {
  const file = await readJobsFile();
  const job = file.jobs.find((item) => item.id === id);
  if (!job) return null;
  const sameHash = file.jobs.filter(
    (item) => item.dedupeHash === job.dedupeHash && item.id !== job.id,
  );
  return { job, sameHash };
}

export async function listStoredJobs(status: StoredJob["status"] = "published") {
  const jobs = await listAllStoredJobs();
  return jobs.filter((job) => job.status === status);
}

function lookupStoredJob(
  bySlug: Map<string, StoredJob>,
  slug: string,
): StoredJob | null {
  const direct = bySlug.get(slug);
  if (direct) return direct;
  const normalized = slugify(slug);
  if (!normalized) return null;
  return bySlug.get(normalized) ?? null;
}

export async function getStoredJobBySlug(slug: string) {
  const { bySlug } = await getDerivedJobsCache();
  const match = lookupStoredJob(bySlug, slug);
  if (!match || match.status !== "published") return null;
  return match;
}

export async function getStoredJobBySlugIncludingExpired(slug: string) {
  const { bySlug } = await getDerivedJobsCache();
  const match = lookupStoredJob(bySlug, slug);
  if (!match) return null;

  if (match.status === "published") {
    if (isInactive(match)) {
      return { job: match, expired: true as const };
    }
    return { job: match, expired: false as const };
  }
  if (match.status === "expired" || isInactive(match)) {
    return { job: match, expired: true as const };
  }
  return null;
}

/**
 * Closed jobs (expired page, not open) with closing date, one per slug: basis for the sitemap
 * and the Indexing API.
 */
export async function listClosedCards() {
  const { bySlug } = await getDerivedJobsCache();
  const out: Array<{ job: JobCardData; closure: { at: number; kind: "deadline" | "gone" } }> = [];
  const seen = new Set<StoredJob>(); // bySlug also holds alternative keys (normalised slug)
  for (const job of bySlug.values()) {
    if (seen.has(job)) continue;
    seen.add(job);
    if (!(job.status === "expired" || (job.status === "published" && isInactive(job)))) continue;
    const closure = expiredClosure(job);
    if (closure) out.push({ job: toJobCard(job), closure });
  }
  return out;
}

/** Days after closing from which a job page responds 410 (all sectors). */
export const PRIVATE_GONE_DAYS = 7;
let goneCache: { source: object; keys: Set<string> } | null = null;

/**
 * Job pages closed for more than PRIVATE_GONE_DAYS days and no longer published with the same
 * slug -> the proxy responds 410 (the normal site page with the "This job has closed" notice). Before:
 * 200 + noindex, which Google kept visiting. There is no public-sector exception and no 301.
 */
export async function listGoneExpiredKeys(now: number = Date.now()): Promise<Set<string>> {
  const derived = await getDerivedJobsCache();
  if (goneCache?.source === derived) return goneCache.keys;
  const live = new Set<string>();
  for (const job of derived.active) {
    live.add(job.slug);
    const normalized = slugify(job.slug);
    if (normalized) live.add(normalized);
  }
  const keys = new Set<string>();
  for (const [key, job] of derived.bySlug) {
    if (live.has(key) || live.has(job.slug)) continue;
    if (!(job.status === "expired" || (job.status === "published" && isInactive(job)))) continue;
    const closure = expiredClosure(job);
    if (!closure || now - closure.at <= PRIVATE_GONE_DAYS * DAY_MS) continue;
    keys.add(key);
  }
  goneCache = { source: derived, keys };
  return keys;
}

export async function listJobCards() {
  const { cards } = await getDerivedJobsCache();
  return cards;
}

function isClosedNoticeTitle(title: string) {
  const t = normalize(title);
  return (
    // Outcome / procedure notices, not jobs: shortlists, results, corrigenda, cancellations.
    t.includes("list of shortlisted candidates") ||
    t.includes("shortlisted candidates") ||
    t.includes("list of successful candidates") ||
    t.includes("recruitment result") ||
    t.includes("screening result") ||
    t.includes("interview schedule") ||
    t.includes("corrigendum") ||
    t.startsWith("cancellation of") ||
    t.startsWith("notice of cancellation") ||
    // Title truncated by the shortener (e.g. "(306 (306 posts)").
    /^\(\d/.test(title.trim())
  );
}

/**
 * Duplicate copy (aggregator copy or repost) -> slug of the open job it duplicates, so the old URL can
 * redirect permanently instead of answering 404. Target: the job named in reviewReason
 * ("Duplicate of source:sourceId"), else an open job with the same dedupeHash (the employer's own first).
 * null when the slug is not a duplicate or the original is no longer open (then 404 as before).
 */
export async function getDuplicateRedirectSlug(slug: string): Promise<string | null> {
  const { bySlug, active } = await getDerivedJobsCache();
  const match = lookupStoredJob(bySlug, slug);
  if (!match || match.status !== "duplicate") return null;
  const named = /^(?:Internal duplicate of|Duplicate of|Duplicado de) ([^:\s]+):(\S+)$/.exec(match.reviewReason || "");
  const others = active.filter((job) => job.slug !== match.slug);
  const target =
    (named && others.find((job) => job.source === named[1] && job.sourceId === named[2])) ||
    others.find((job) => job.dedupeHash === match.dedupeHash && !AGGREGATOR_SOURCES.has(job.source)) ||
    others.find((job) => job.dedupeHash === match.dedupeHash);
  return target ? target.slug : null;
}

export async function getJobCard(slug: string) {
  const found = await getStoredJobBySlugIncludingExpired(slug);
  if (!found) return null;
  const { canonicalOf, companyNames } = await getDerivedJobsCache();
  const card = toJobCard(found.job);
  const company = companyNames.get(card.company);
  return {
    job: company ? { ...card, company } : card,
    expired: found.expired,
    canonicalSlug: found.expired ? undefined : canonicalOf.get(found.job.slug),
    closure: found.expired ? expiredClosure(found.job) : null,
  };
}

export type IngestJobInput = {
  title: string;
  company: string;
  location_district: string;
  location_concelho?: string | null;
  profession: string;
  specialty?: string | null;
  sector: "public" | "private" | "ngo";
  contract_type?: string | null;
  description: string;
  requirements?: string | null;
  salary?: string | null;
  application_url: string;
  source: string;
  source_id: string;
  published_at?: string | null;
  expires_at?: string | null;
  status?: StoredJob["status"];
  review_reason?: string | null;
};

/**
 * Some sources provide only an excerpt (~250 characters); the full description
 * comes from the detail page, acquired separately. A short excerpt does not replace
 * a fuller description of the same job.
 */
function keepFullerDescription(existing: StoredJob | undefined, incoming: string) {
  const current = existing?.description || "";
  if (current.length <= incoming.length || incoming.length >= 400) return incoming;
  const head = normalize(incoming.replace(/(?:\.\.\.|…)\s*$/, "")).slice(0, 60);
  const sameText = Boolean(head) && normalize(current).includes(head);
  return sameText || existing?.source === "net_empregos" ? current : incoming;
}

/** Aggregators: they lose against the same job published by the employer itself. */
const AGGREGATOR_SOURCES = new Set<string>([
  // General job boards / aggregators (source ids): if the employer publishes the same
  // job directly, its own becomes the main one and the copy stays as a duplicate.
  "reliefweb",
  "myjobmag",
  "fuzu",
  "jobberman",
]);

export function ingestJobs(...args: Parameters<typeof ingestJobsUnlocked>) {
  return withJobsFileLock("ingest", () => ingestJobsUnlocked(...args));
}

export type IngestOptions = {
  /** false: the scraper knows the batch is incomplete (do not expire the missing ones). */
  expireMissing?: boolean;
  /** The list is complete even if small (expires the missing ones with any batch > 0). */
  authoritative?: boolean;
};

async function ingestJobsUnlocked(
  source: string,
  incoming: IngestJobInput[],
  options: IngestOptions = {},
) {
  const file = await readFileJobs();
  const now = new Date().toISOString();
  const bySourceId = new Map(
    file.jobs
      .filter((job) => job.source === source)
      .map((job) => [`${job.source}:${job.sourceId}`, job] as const),
  );
  const byHash = new Map(file.jobs.map((job) => [job.dedupeHash, job] as const));
  // Open jobs published by the employer itself (not an aggregator), by hash.
  const employerHashes = new Set(
    file.jobs
      .filter(
        (job) =>
          !AGGREGATOR_SOURCES.has(job.source) &&
          (job.status === "published" || job.status === "pending_review"),
      )
      .map((job) => job.dedupeHash),
  );

  let created = 0;
  let updated = 0;
  let ignored = 0;
  let review = 0;

  for (const item of incoming) {
    const title = shortenJobTitle(cleanTitleText(item.title || ""));
    const company = decodeHtmlEntities(item.company || "").trim();
    const district = item.location_district?.trim();
    const applicationUrl = item.application_url?.trim();
    const sourceId = String(item.source_id || "").trim();

    if (!title || !company || !district || !applicationUrl || !sourceId) {
      ignored += 1;
      continue;
    }

    const dedupeHash = makeDedupeHash(title, company, district);
    const existingSameSource = bySourceId.get(`${source}:${sourceId}`);
    const existingHash = byHash.get(dedupeHash);
    const description = keepFullerDescription(
      existingSameSource,
      cleanDescription(decodeHtmlEntities(item.description || "").trim() || title),
    );
    const profession = !item.profession?.trim() || item.profession.trim() === "Other"
        ? guessProfession(title, item.profession?.trim() || "Other")
        : item.profession.trim();
    const incomplete = !description || description.length < 40 || !profession;

    let status: StoredJob["status"] =
      item.status || (incomplete ? "pending_review" : "published");
    let reviewReason = item.review_reason || null;

    if (!existingSameSource && existingHash) {
      const hashIsLive =
        existingHash.status === "published" ||
        existingHash.status === "pending_review";
      if (
        existingHash.source !== source &&
        hashIsLive &&
        AGGREGATOR_SOURCES.has(existingHash.source) &&
        !AGGREGATOR_SOURCES.has(source)
      ) {
        // The job existed through an aggregator; the employer's one (full description,
        // direct application) becomes the main one and the copy stays as a duplicate.
        existingHash.status = "duplicate";
        existingHash.reviewReason = `Duplicate of ${source}:${sourceId}`;
        existingHash.updatedAt = now;
      } else if (existingHash.source !== source && hashIsLive) {
        status = "duplicate";
        reviewReason = `Duplicate of ${existingHash.source}:${existingHash.sourceId}`;
      } else if (
        existingHash.source === source &&
        existingHash.sourceId !== sourceId &&
        hashIsLive
      ) {
        // Same source, same title/employer/state, different source IDs
        // (e.g. the source republishes the same job with another sourceId).
        status = "duplicate";
        reviewReason = `Internal duplicate of ${existingHash.source}:${existingHash.sourceId}`;
      }
    }

    if (
      AGGREGATOR_SOURCES.has(source) &&
      status !== "duplicate" &&
      employerHashes.has(dedupeHash)
    ) {
      // Aggregator copy of a job that the employer publishes directly.
      status = "duplicate";
      reviewReason = "Duplicate of a job published directly by the employer";
    }

    if (status === "pending_review") review += 1;

    const slugBase = buildJobSlug(title, company, sourceId);
    const existingSlug = existingSameSource?.slug;
    const slug =
      existingSlug && !slugNeedsRepair(existingSlug) ? existingSlug : slugBase;
    const next: StoredJob = {
      id: existingSameSource?.id || crypto.randomUUID(),
      slug,
      title,
      company,
      locationDistrict: district,
      locationConcelho: item.location_concelho?.trim() || null,
      profession,
      specialty: item.specialty?.trim() || null,
      sector: item.sector,
      contractType: item.contract_type?.trim() || null,
      description,
      requirements: item.requirements
        ? decodeHtmlEntities(item.requirements).trim() || null
        : null,
      salary: item.salary?.trim() || null,
      applicationUrl,
      source,
      sourceId,
      dedupeHash,
      status,
      reviewReason,
      publishedAt: ingestPublishedAt(
          item.published_at,
          existingSameSource?.publishedAt,
          existingSameSource?.createdAt || now,
        ),
      expiresAt: item.expires_at || null,
      lastSeenAt: now,
      createdAt: existingSameSource?.createdAt || now,
      updatedAt: now,
    };

    if (existingSameSource) {
      const index = file.jobs.findIndex((job) => job.id === existingSameSource.id);
      file.jobs[index] = next;
      updated += 1;
    } else {
      file.jobs.push(next);
      created += 1;
      bySourceId.set(`${source}:${sourceId}`, next);
      byHash.set(dedupeHash, next);
    }
  }

  // Soft-expire jobs from this source that disappeared from the latest scrape.
  // Not with partial batches: a source returning a few jobs instead of hundreds
  // must not expire all the others. It expires only with a batch of at least half of what was
  // published (or if the scraper declares the list complete) and never with 0 jobs.
  const existingPublished = file.jobs.filter(
    (job) => job.source === source && job.status === "published",
  ).length;
  const shouldExpireMissing =
    options.expireMissing !== false &&
    incoming.length > 0 &&
    (options.authoritative === true ||
      incoming.length >= Math.floor(existingPublished * 0.5));
  // With a partial batch, a job that has not appeared for more than 3 days expires anyway
  // (if the source really shrinks, old ones do not stay published forever).
  const staleBefore = Date.now() - 3 * 24 * 3600 * 1000;
  if (incoming.length > 0) {
    const seen = new Set(incoming.map((item) => String(item.source_id)));
    for (const job of file.jobs) {
      if (job.source !== source || job.status !== "published" || seen.has(job.sourceId)) continue;
      const lastSeen = Date.parse(job.lastSeenAt || job.updatedAt || "");
      if (shouldExpireMissing || (!Number.isNaN(lastSeen) && lastSeen < staleBefore)) {
        job.status = "expired";
        job.updatedAt = now;
      }
    }
  }

  // 25y: fonte a 0 → vagas dela não vistas há > 7 dias; qualquer vaga não vista há > 30 dias (ver unseen-expiry.ts).
  expireLongUnseen(file.jobs, source, incoming.length === 0 && options.expireMissing !== false, now);
  file.updatedAt = now;
  await writeJobsFile(file);

  return {
    source,
    created,
    updated,
    ignored,
    review,
    total: file.jobs.filter((job) => job.status === "published").length,
  };
}

export function reclassifyAltroProfessions(...args: Parameters<typeof reclassifyAltroProfessionsUnlocked>) {
  return withJobsFileLock("reclassify", () => reclassifyAltroProfessionsUnlocked(...args));
}

async function reclassifyAltroProfessionsUnlocked() {
  const file = await readFileJobs();
  let changed = 0;
  const now = new Date().toISOString();
  for (const job of file.jobs) {
    if (job.status !== "published" && job.status !== "pending_review") continue;
    if (isClosedNoticeTitle(job.title) && job.status === "published") {
      job.status = "expired";
      job.updatedAt = now;
      changed += 1;
      continue;
    }
    // Always from the title, with no fallback to the current category.
    const next = guessProfession(job.title, "Other");
    if (!next || next === job.profession) continue;
    job.profession = next;
    job.updatedAt = now;
    changed += 1;
  }
  if (changed > 0) {
    file.updatedAt = now;
    await writeJobsFile(file);
  }
  return { changed, total: file.jobs.length };
}

/** Shortens long titles to the role only (light English cleaner). */
export function shortenPublishedJobTitles(...args: Parameters<typeof shortenPublishedJobTitlesUnlocked>) {
  return withJobsFileLock("shorten-titles", () => shortenPublishedJobTitlesUnlocked(...args));
}

async function shortenPublishedJobTitlesUnlocked() {
  const file = await readFileJobs();
  let changed = 0;
  const now = new Date().toISOString();
  for (const job of file.jobs) {
    if (job.status !== "published" && job.status !== "pending_review") continue;
    const nextTitle = shortenJobTitle(job.title);
    if (!nextTitle || nextTitle === job.title) continue;
    job.title = nextTitle;
    job.dedupeHash = makeDedupeHash(
      nextTitle,
      job.company,
      job.locationDistrict,
    );
    const nextProfession = guessProfession(nextTitle, job.profession || "Other");
    if (nextProfession) job.profession = nextProfession;
    job.updatedAt = now;
    changed += 1;
  }
  if (changed > 0) {
    file.updatedAt = now;
    await writeJobsFile(file);
  }
  return { changed, total: file.jobs.length };
}

/** Marks published/pending jobs with the same dedupeHash as duplicates (keeps the oldest). */
export function collapseDuplicateHashes(...args: Parameters<typeof collapseDuplicateHashesUnlocked>) {
  return withJobsFileLock("collapse-duplicates", () => collapseDuplicateHashesUnlocked(...args));
}

async function collapseDuplicateHashesUnlocked() {
  const file = await readFileJobs();
  const now = new Date().toISOString();
  const groups = new Map<string, StoredJob[]>();
  for (const job of file.jobs) {
    if (job.status !== "published" && job.status !== "pending_review") continue;
    const list = groups.get(job.dedupeHash) || [];
    list.push(job);
    groups.set(job.dedupeHash, list);
  }

  let collapsed = 0;
  for (const [, list] of groups) {
    if (list.length < 2) continue;
    list.sort((a, b) => {
      const aTime = Date.parse(a.createdAt || a.publishedAt || "") || 0;
      const bTime = Date.parse(b.createdAt || b.publishedAt || "") || 0;
      return aTime - bTime;
    });
    const keep = list[0];
    for (const job of list.slice(1)) {
      job.status = "duplicate";
      job.reviewReason = `Duplicado de ${keep.source}:${keep.sourceId}`;
      job.updatedAt = now;
      collapsed += 1;
    }
  }

  if (collapsed > 0) {
    file.updatedAt = now;
    await writeJobsFile(file);
  }
  return { collapsed, total: file.jobs.length };
}

export async function getJobStats() {
  const file = await readJobsFile();
  const published = file.jobs.filter((job) => job.status === "published");
  const bySource = published.reduce<Record<string, number>>((acc, job) => {
    acc[job.source] = (acc[job.source] || 0) + 1;
    return acc;
  }, {});
  const byStatus = file.jobs.reduce<Record<string, number>>((acc, job) => {
    acc[job.status] = (acc[job.status] || 0) + 1;
    return acc;
  }, {});
  return {
    updatedAt: file.updatedAt,
    total: file.jobs.length,
    published: published.length,
    pendingReview: byStatus.pending_review || 0,
    hidden: byStatus.hidden || 0,
    expired: byStatus.expired || 0,
    duplicate: byStatus.duplicate || 0,
    bySource,
    byStatus,
  };
}
