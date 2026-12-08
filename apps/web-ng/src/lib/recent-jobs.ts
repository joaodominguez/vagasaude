import type { Metadata } from "next";
import type { Job } from "@/lib/jobs";
import { isSitemapJob } from "@/lib/indexable";
import { categoryPagePath } from "@/lib/categories";
import { absoluteUrl, SITE_NAME, truncateMeta } from "@/lib/seo";

/**
 * "Today's jobs" (/jobs/today): jobs added to the site in the last 48 h, paginated, with a direct link
 * to each. It is the discovery path for natural crawling of new jobs (Googlebot arrives from here
 * without depending on the 200 submissions/day of the Indexing API). Only jobs in jobs.xml
 * (same criterion) are included: no links to noindex or expiring pages.
 */
export const RECENT_PATH = "/jobs/today";
export const RECENT_HOURS = 48;
/**
 * New jobs per day are limited: below MIN_RECENT in the last 48 h the window widens to 7 days
 * (and to 30 days if even that is almost empty).
 */
const MIN_RECENT = 25;
const FALLBACK_HOURS = 7 * 24;
const LAST_RESORT_HOURS = 30 * 24;
export const RECENT_PAGE_SIZE = 50;

export type RecentSet = { jobs: Job[]; hours: number };

/**
 * When the job entered the site: the first time we saw it (firstSeenAt = createdAt), not the source
 * date, which some sources move forward when they "republish" old adverts.
 * Without firstSeenAt (sample data) it falls back to the publication date.
 */
export function entryTime(job: Pick<Job, "publishedAt" | "firstSeenAt">): number {
  const seen = job.firstSeenAt ? Date.parse(job.firstSeenAt) : Number.NaN;
  return Number.isNaN(seen) ? Date.parse(job.publishedAt) : seen;
}


export function listRecentJobs(jobs: Job[], now: number = Date.now()): RecentSet {
  const indexable = jobs.filter((job) => isSitemapJob(job, now));
  const within = (hours: number) =>
    indexable.filter((job) => {
      const t = entryTime(job);
      return !Number.isNaN(t) && t <= now && now - t <= hours * 3_600_000;
    });
  let hours = RECENT_HOURS;
  let recent = within(hours);
  if (recent.length < MIN_RECENT) {
    hours = FALLBACK_HOURS;
    recent = within(hours);
  }
  if (recent.length < MIN_RECENT) {
    hours = LAST_RESORT_HOURS;
    recent = within(hours);
  }
  recent.sort(
    (a, b) => entryTime(b) - entryTime(a) || a.title.localeCompare(b.title, "en"),
  );
  return { jobs: recent, hours };
}

const nf = new Intl.NumberFormat("en-NG");

export function windowLabel(hours: number) {
  if (hours <= 48) return "in the last 48 hours";
  return hours <= 7 * 24 ? "in the last 7 days" : "in the last 30 days";
}

function windowShort(hours: number) {
  if (hours <= 48) return "";
  return hours <= 7 * 24 ? "from the last 7 days" : "from the last 30 days";
}

export function recentTotalPages(count: number) {
  return Math.max(1, Math.ceil(count / RECENT_PAGE_SIZE));
}

export function sliceRecentPage<T>(items: T[], page: number) {
  const start = (page - 1) * RECENT_PAGE_SIZE;
  return items.slice(start, start + RECENT_PAGE_SIZE);
}

/** Label of the link to the page (home): "See today's 120 jobs". */
export function recentLinkLabel(set: RecentSet) {
  return set.hours <= 48
    ? `See today's ${nf.format(set.jobs.length)} jobs`
    : `See the ${nf.format(set.jobs.length)} most recent jobs`;
}

export function recentHeading(set: RecentSet) {
  const n = nf.format(set.jobs.length);
  return set.hours <= 48
    ? `Today's jobs: ${n} new healthcare jobs`
    : `Latest jobs: ${n} healthcare jobs ${windowShort(set.hours)}`.trim();
}

function countTop(values: string[], limit: number): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const value of values) {
    const key = value.trim();
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en"))
    .slice(0, limit);
}

function joinList(items: string[]) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export function buildRecentIntro(set: RecentSet) {
  const { jobs, hours } = set;
  const n = jobs.length;
  const professions = countTop(
    jobs.map((job) => job.profession).filter((p) => p && p !== "Other"),
    3,
  );
  const states = countTop(jobs.map((job) => job.district), 3);
  const employers = countTop(jobs.map((job) => job.company), 3);
  const parts = [
    `${n === 1 ? "1 job was posted" : `${nf.format(n)} jobs were posted`} ${windowLabel(hours)} in Nigeria, newest first.`,
  ];
  if (professions.length > 0) {
    parts.push(
      `The most requested professions are ${joinList(professions.map(([name, c]) => `${name.toLowerCase()} (${c})`))}.`,
    );
  }
  if (states.length > 0) {
    parts.push(`By state, ${joinList(states.map(([name, c]) => `${name} (${c})`))} stand out.`);
  }
  if (employers.length > 0) {
    parts.push(
      `Among the employers that posted the most are ${joinList(employers.map(([name, c]) => `${name} (${c})`))}.`,
    );
  }
  parts.push("The list is updated several times a day, from the employers' own sites and official portals.");
  return parts.join(" ");
}

export function buildRecentMetadata(set: RecentSet, page = 1): Metadata {
  const n = nf.format(set.jobs.length);
  const baseTitle =
    set.hours <= 48
      ? `Today's jobs: ${n} new healthcare jobs in Nigeria`
      : `Latest jobs: ${n} healthcare jobs in Nigeria`;
  const title = page > 1 ? `${baseTitle} - page ${page}` : baseTitle;
  const description = truncateMeta(
    `${n} ${set.jobs.length === 1 ? "job posted" : "jobs posted"} ${windowLabel(set.hours)}: doctors, nurses, pharmacists, lab scientists and other healthcare professionals, from hospitals, NGOs and private employers across Nigeria. Apply on the employer's site.`,
    160,
  );
  const url = categoryPagePath(RECENT_PATH, page);
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: { index: true, follow: true },
    openGraph: { title, description, url, type: "website", siteName: SITE_NAME, locale: "en_NG" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export function buildRecentItemListJsonLd(set: RecentSet, pageJobs: Job[], page: number) {
  const offset = (page - 1) * RECENT_PAGE_SIZE;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: page > 1 ? `Today's jobs - page ${page}` : "Today's jobs",
    url: absoluteUrl(categoryPagePath(RECENT_PATH, page)),
    numberOfItems: pageJobs.length,
    itemListElement: pageJobs.map((job, index) => ({
      "@type": "ListItem",
      position: offset + index + 1,
      url: absoluteUrl(`/jobs/${job.slug}`),
      name: job.title,
    })),
  };
}
