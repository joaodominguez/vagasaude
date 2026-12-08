/**
 * Employer pages (/employers/[slug]) for healthcare professionals.
 *
 * Groups the open jobs by employer (name already normalised in the cards). A page is generated only
 * for employers with at least EMPLOYER_MIN_JOBS jobs; anonymous adverts ("confidential employer"...)
 * stay excluded. Everything is computed from the jobs: no reviews, ratings or patient data.
 */
import type { Job } from "@/lib/jobs";
import { categoryPath, isCategoryEligible, toCategorySlug } from "@/lib/categories";
import { parseAnnouncedSalary } from "@/lib/seo";
import { validLastmodMs } from "@/lib/lastmod";
import { formatNaira } from "@/lib/format";

export const EMPLOYER_MIN_JOBS = 5;
export const EMPLOYER_JOBS_SHOWN = 30;

const ANONYMOUS_RE = /confidential (?:employer|company|client|organi[sz]ation)|employer (?:not (?:stated|specified|disclosed)|confidential)|client of (?:the )?(?:recruiter|agency)|anonymous (?:employer|company)|\bconfidential\b|\bn\/?a$/i;

export type Employer = {
  slug: string;
  name: string;
  path: string;
  jobs: Job[];
};

export function employerPath(slug: string) {
  return `/employers/${slug}`;
}

const cache = new WeakMap<Job[], Employer[]>();

/**
 * Hysteresis: an employer with EMPLOYER_MIN_JOBS jobs in the last EMPLOYER_HISTORY_DAYS days
 * (open + expired ones seen in that period) keeps its page as long as it has at least 1 open job.
 * Otherwise, dropping from 5 to 4 jobs would redirect the page and Google would lose pages it
 * already showed. The history is recorded by jobs-data for each job list (same reference).
 */
export const EMPLOYER_HISTORY_DAYS = 30;

type HistoryJob = {
  company: string | null;
  status: string;
  lastSeenAt?: string | null;
  updatedAt?: string | null;
};

const historyByJobs = new WeakMap<Job[], Map<string, number>>();

export function hasEmployerHistory(jobs: Job[]) {
  return historyByJobs.has(jobs);
}

export function setEmployerHistory(jobs: Job[], history: Map<string, number>) {
  historyByJobs.set(jobs, history);
}

/** Jobs per employer (slug): open + expired ones seen in the last EMPLOYER_HISTORY_DAYS days. */
export function countEmployerHistory(stored: HistoryJob[], now = Date.now()) {
  const cutoff = now - EMPLOYER_HISTORY_DAYS * 86_400_000;
  const counts = new Map<string, number>();
  for (const job of stored) {
    if (job.status === "expired") {
      const seen = Date.parse(job.lastSeenAt || job.updatedAt || "");
      if (Number.isNaN(seen) || seen < cutoff) continue;
    } else if (job.status !== "published") {
      continue;
    }
    const name = (job.company || "").trim();
    if (!name || ANONYMOUS_RE.test(name)) continue;
    const slug = toCategorySlug(name);
    if (!slug) continue;
    counts.set(slug, (counts.get(slug) ?? 0) + 1);
  }
  return counts;
}

/** Eligible employers, by number of jobs (descending). */
export function listEmployers(jobs: Job[]): Employer[] {
  const cached = cache.get(jobs);
  if (cached) return cached;
  const history = historyByJobs.get(jobs);
  const groups = new Map<string, { names: Map<string, number>; jobs: Job[] }>();
  for (const job of jobs) {
    const name = (job.company || "").trim();
    if (!name || ANONYMOUS_RE.test(name)) continue;
    const slug = toCategorySlug(name);
    if (!slug) continue;
    const group: { names: Map<string, number>; jobs: Job[] } = groups.get(slug) ?? { names: new Map(), jobs: [] };
    group.names.set(name, (group.names.get(name) ?? 0) + 1);
    group.jobs.push(job);
    groups.set(slug, group);
  }
  const list: Employer[] = [];
  for (const [slug, group] of groups) {
    if (group.jobs.length < EMPLOYER_MIN_JOBS && (history?.get(slug) ?? 0) < EMPLOYER_MIN_JOBS) continue;
    const name = [...group.names.entries()].sort((a, b) => b[1] - a[1])[0][0];
    list.push({ slug, name, path: employerPath(slug), jobs: group.jobs });
  }
  list.sort((a, b) => b.jobs.length - a.jobs.length || a.name.localeCompare(b.name, "en"));
  cache.set(jobs, list);
  return list;
}

export function findEmployer(jobs: Job[], slug: string) {
  return listEmployers(jobs).find((employer) => employer.slug === slug) ?? null;
}

/** Employer with jobs but below the minimum (redirect to the index, not 404). */
export function hasAnyJobs(jobs: Job[], slug: string) {
  return jobs.some((job) => job.company && toCategorySlug(job.company) === slug);
}

function topCounts(values: string[], limit: number) {
  const map = new Map<string, number>();
  for (const value of values) {
    if (!value) continue;
    map.set(value, (map.get(value) ?? 0) + 1);
  }
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en"))
    .slice(0, limit)
    .map(([label, count]) => ({ label, count }));
}

export type EmployerLink = { label: string; count: number; href: string | null };

export function employerStats(employer: Employer, allJobs: Job[]) {
  const professions: EmployerLink[] = topCounts(employer.jobs.map((j) => j.profession), 8).map(
    (item) => ({
      ...item,
      href: isCategoryEligible(allJobs, item.label, null) ? categoryPath(item.label, null) : null,
    }),
  );
  const districts: EmployerLink[] = topCounts(employer.jobs.map((j) => j.district), 8).map(
    (item) => ({
      ...item,
      href: isCategoryEligible(allJobs, null, item.label) ? categoryPath(null, item.label) : null,
    }),
  );
  const cities = topCounts(employer.jobs.map((j) => j.city).filter(Boolean), 10);
  return { count: employer.jobs.length, professions, districts, cities, salaries: salaryStats(employer.jobs) };
}

export type SalaryRow = { profession: string; samples: number; min: number; max: number; median: number };

/** Monthly salaries stated in the adverts (midpoint of each range). Only professions with at least 3 samples. */
function salaryStats(jobs: Job[]): SalaryRow[] {
  const byProfession = new Map<string, number[]>();
  for (const job of jobs) {
    const parsed = parseAnnouncedSalary(job.salary);
    if (!parsed || parsed.unitText !== "MONTH") continue;
    const value =
      parsed.value ??
      (parsed.minValue != null && parsed.maxValue != null
        ? (parsed.minValue + parsed.maxValue) / 2
        : undefined);
    if (!value || value < 30_000 || value > 30_000_000) continue;
    const list = byProfession.get(job.profession) ?? [];
    list.push(value);
    byProfession.set(job.profession, list);
  }
  const rows: SalaryRow[] = [];
  for (const [profession, values] of byProfession) {
    if (values.length < 3) continue;
    values.sort((a, b) => a - b);
    rows.push({
      profession,
      samples: values.length,
      min: values[0],
      max: values[values.length - 1],
      median: values[Math.floor(values.length / 2)],
    });
  }
  return rows.sort((a, b) => b.samples - a.samples).slice(0, 6);
}

export function formatMoney(value: number) {
  return formatNaira(value);
}

function listLabels(items: { label: string }[], max = 3) {
  const labels = items.slice(0, max).map((item) => item.label);
  if (labels.length <= 1) return labels.join("");
  return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}

export function employerIntro(employer: Employer, stats: ReturnType<typeof employerStats>) {
  const plural = stats.count === 1 ? "open job" : "open jobs";
  return (
    `${employer.name} has ${stats.count} ${plural} on MedJobs Nigeria, mainly in ` +
    `${listLabels(stats.professions)}` +
    (stats.districts.length ? `, mostly in ${listLabels(stats.districts)}` : "") +
    ". Jobs are updated every day from official sources and employers' own recruitment sites; " +
    "you always apply through the official channel given in each job."
  );
}

export function employerFaq(employer: Employer, stats: ReturnType<typeof employerStats>) {
  const faq: Array<{ q: string; a: string }> = [
    {
      q: `How many jobs does ${employer.name} have?`,
      a: `There ${stats.count === 1 ? "is" : "are"} currently ${stats.count} open ${stats.count === 1 ? "job" : "jobs"} from ${employer.name} on MedJobs Nigeria. The number changes every day as new jobs are posted and others close.`,
    },
    {
      q: `Which professionals does ${employer.name} hire?`,
      a: `The areas with the most jobs are ${stats.professions.map((p) => `${p.label} (${p.count})`).slice(0, 5).join(", ")}.`,
    },
  ];
  if (stats.districts.length) {
    faq.push({
      q: `In which states does ${employer.name} have jobs?`,
      a: `There are jobs mainly in ${stats.districts.map((d) => `${d.label} (${d.count})`).slice(0, 6).join(", ")}${
        stats.cities.length ? `; the locations with the most jobs are ${listLabels(stats.cities, 4)}` : ""
      }.`,
    });
  }
  if (stats.salaries.length) {
    const top = stats.salaries[0];
    faq.push({
      q: `How much does ${employer.name} pay?`,
      a: `Among the jobs that state the pay, the monthly median for ${top.profession} is ${formatMoney(top.median)} (from ${formatMoney(top.min)} to ${formatMoney(top.max)}, across ${top.samples} jobs). Many jobs do not state the pay: always check it in the advert.`,
    });
  }
  faq.push({
    q: `How do I apply for a job at ${employer.name}?`,
    a: `Open the job you are interested in and use the apply button: it takes you to the official channel (the employer's careers site or recruitment platform). MedJobs Nigeria never asks for payment and does not act as an intermediary in applications.`,
  });
  return faq;
}

/** Real lastmod: the employer's most recent job. */
export function employerLastmod(employer: Employer, fallback: Date) {
  const now = Date.now();
  let newest = 0;
  for (const job of employer.jobs) {
    const t = validLastmodMs(job.publishedAt, now);
    if (t != null && t <= now && t > newest) newest = t;
  }
  return newest ? new Date(newest) : fallback;
}
