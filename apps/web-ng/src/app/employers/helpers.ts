import type { Job } from "@/lib/jobs";
import { daysUntilDeadline } from "@/lib/job-display";
import { JOB_SOURCES } from "@/lib/sources";
import { stateShort } from "@/lib/locative";

/** Local helpers for the employer pages (English, Nigeria). */

/** Most common sector among an employer's jobs. */
export function employerSector(jobs: Job[]): Job["sector"] {
  const counts = new Map<Job["sector"], number>();
  for (const job of jobs) counts.set(job.sector, (counts.get(job.sector) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Private";
}

/** Main state (most frequent) and number of states covered. Display label uses "FCT (Abuja)". */
export function employerStates(jobs: Job[]) {
  const counts = new Map<string, number>();
  for (const job of jobs) if (job.district && job.district !== "Nigeria") counts.set(job.district, (counts.get(job.district) ?? 0) + 1);
  const list = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en"));
  return { main: list[0] ? stateShort(list[0][0]) : null, count: list.length };
}

/** Sources that aggregate many employers: they are not the employer's own website. */
const AGGREGATOR_RE = /reliefweb|myjobmag|fuzu|jobberman|job board|federal character|fcsc|civil service/i;

/** The employer's own careers page, when we know it from one of its own sources (never an aggregator). */
export function officialJobsLink(jobs: Job[]): { url: string; label: string } | null {
  const counts = new Map<string, number>();
  for (const job of jobs) {
    const id = job.source?.toLowerCase();
    if (!id) continue;
    const meta = JOB_SOURCES.find((s) => s.id === id);
    if (!meta || AGGREGATOR_RE.test(`${meta.name} ${meta.shortName}`)) continue;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const meta = best ? JOB_SOURCES.find((s) => s.id === best) : null;
  return meta ? { url: meta.url, label: "Careers page on the official website" } : null;
}

/** Open jobs whose closing date falls within `days` days, nearest first. */
export function upcomingDeadlines(jobs: Job[], days = 30, now = Date.now()) {
  return jobs
    .filter((job) => {
      const left = daysUntilDeadline(job.expiresAt, now);
      return left !== null && left >= 0 && left <= days;
    })
    .sort((a, b) => Date.parse(a.expiresAt as string) - Date.parse(b.expiresAt as string));
}

function listLabels(items: { label: string }[], max = 3) {
  const labels = items.slice(0, max).map((item) => item.label);
  if (labels.length <= 1) return labels.join("");
  return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}

type StatItem = { label: string; count: number };

export function employerIntroText(
  name: string,
  siteName: string,
  stats: { count: number; professions: StatItem[]; districts: StatItem[] },
) {
  return (
    `${name} has ${stats.count} open ${stats.count === 1 ? "job" : "jobs"} on ${siteName}` +
    (stats.professions.length ? `, mostly in ${listLabels(stats.professions)}` : "") +
    (stats.districts.length ? `, mainly in ${listLabels(stats.districts.map((d) => ({ label: stateShort(d.label) })))}` : "") +
    ". Jobs are refreshed regularly from the employer's own website and official sources; you always apply on the employer's own page."
  );
}

export function employerFaqItems(
  name: string,
  siteName: string,
  stats: { count: number; professions: StatItem[]; districts: StatItem[]; cities: StatItem[] },
) {
  const faq: Array<{ q: string; a: string }> = [
    {
      q: `How many jobs does ${name} have?`,
      a: `Right now there ${stats.count === 1 ? "is 1 open job" : `are ${stats.count} open jobs`} from ${name} on ${siteName}. The number changes as new jobs are published and others close.`,
    },
  ];
  if (stats.professions.length) {
    faq.push({
      q: `Which professionals is ${name} looking for?`,
      a: `The areas with most jobs are ${stats.professions.map((p) => `${p.label} (${p.count})`).slice(0, 5).join(", ")}.`,
    });
  }
  if (stats.districts.length) {
    faq.push({
      q: `In which states does ${name} have jobs?`,
      a: `Mostly in ${stats.districts.map((d) => `${stateShort(d.label)} (${d.count})`).slice(0, 6).join(", ")}${
        stats.cities.length ? `; the places with most jobs are ${listLabels(stats.cities, 4)}` : ""
      }.`,
    });
  }
  faq.push({
    q: `How do I apply for a job at ${name}?`,
    a: `Open the job you are interested in and use the apply button: it takes you to the employer's official application page. ${siteName} never charges candidates and does not handle applications. Never pay to apply.`,
  });
  return faq;
}
