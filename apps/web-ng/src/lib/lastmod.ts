/**
 * Sitemap lastmod: only plausible, stable dates.
 * Invalid = unparseable, before 2020-01-01 or more than 1 day in the future (e.g. "1099-12-31"
 * from a publication date misread at the source).
 */
export const LASTMOD_MIN_MS = Date.UTC(2020, 0, 1);
const DAY_MS = 86_400_000;

/** Instant (ms) if the date is a valid lastmod; otherwise null. */
export function validLastmodMs(value: string | null | undefined, now: number = Date.now()): number | null {
  if (!value) return null;
  const t = Date.parse(value);
  if (Number.isNaN(t) || t < LASTMOD_MIN_MS || t > now + DAY_MS) return null;
  return t;
}

/** First valid date in the list (publication, then createdAt/firstSeenAt); null if none qualifies. */
export function pickLastmod(values: Array<string | null | undefined>, now: number = Date.now()): Date | null {
  for (const value of values) {
    const t = validLastmodMs(value, now);
    if (t != null) return new Date(t);
  }
  return null;
}

/**
 * One entry per slug: slugs truncated to 100 characters can collide between different jobs and the
 * sitemap would repeat the URL. Keeps the first, which is the one the page shows (jobs-data.getJob uses find()).
 */
export function dedupeBySlug<T extends { slug: string }>(jobs: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const job of jobs) {
    if (seen.has(job.slug)) continue;
    seen.add(job.slug);
    out.push(job);
  }
  return out;
}
