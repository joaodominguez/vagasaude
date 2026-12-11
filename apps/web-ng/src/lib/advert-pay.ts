import { parseAnnouncedSalary } from "@/lib/seo";

/**
 * Pay stated in similar adverts (same profession) among the jobs open on the site right now.
 * It is not the pay of the job being viewed: it only summarises what other employers published.
 *
 * Rules:
 *  - only naira amounts per month (bands "NGN 150,000-250,000 per month" or a single figure);
 *  - at least MIN_ADVERTS adverts with a monthly salary, otherwise nothing is shown;
 *  - headline = median of the band midpoints; the most common band is added only when it covers
 *    at least COMMON_MIN_SHARE of the adverts (otherwise it would contradict the median).
 */
export const MIN_ADVERTS = 6;
/** The most common band is only quoted when at least this share of the adverts states it. */
export const COMMON_MIN_SHARE = 1 / 3;

type PayJob = {
  slug?: string;
  profession?: string | null;
  salary?: string | null;
};

export type AdvertPay = {
  profession: string;
  /** Number of adverts with a monthly naira salary in this profession. */
  adverts: number;
  /** Most frequent band (or figure) and how many adverts state it; null when it is not representative. */
  common: { low: number; high: number; count: number } | null;
  /** Median of the band midpoints. */
  median: number;
};

function monthlyBand(salary: string | null | undefined): [number, number] | null {
  const parsed = parseAnnouncedSalary(salary);
  if (!parsed || parsed.unitText !== "MONTH") return null;
  // Amounts in other currencies ("USD 100-150 per month") are not naira.
  if (/\b(usd|eur|gbp)\b|[$€£]/i.test(salary ?? "")) return null;
  const low = parsed.minValue ?? parsed.value;
  const high = parsed.maxValue ?? parsed.value;
  if (low == null || high == null || low < 30_000 || high > 30_000_000) return null;
  return [low, high];
}

export function advertPay(profession: string | null | undefined, jobs: PayJob[]): AdvertPay | null {
  if (!profession || profession === "Other") return null;
  const bands = jobs
    .filter((job) => job.profession === profession)
    .map((job) => monthlyBand(job.salary))
    .filter((band): band is [number, number] => band != null);
  if (bands.length < MIN_ADVERTS) return null;

  const counts = new Map<string, { low: number; high: number; n: number }>();
  for (const [low, high] of bands) {
    const key = `${low}-${high}`;
    const entry = counts.get(key) ?? { low, high, n: 0 };
    entry.n += 1;
    counts.set(key, entry);
  }
  // Most frequent; on a tie, the lower band (the conservative reading).
  const common = [...counts.values()].sort((a, b) => b.n - a.n || a.low - b.low)[0];

  const mids = bands.map(([low, high]) => (low + high) / 2).sort((a, b) => a - b);
  const half = Math.floor(mids.length / 2);
  const median = mids.length % 2 ? mids[half] : (mids[half - 1] + mids[half]) / 2;

  return {
    profession,
    adverts: bands.length,
    common: common.n / bands.length >= COMMON_MIN_SHARE ? { low: common.low, high: common.high, count: common.n } : null,
    median: Math.round(median / 1000) * 1000,
  };
}
