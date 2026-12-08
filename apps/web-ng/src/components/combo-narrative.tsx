import Link from "@/components/site-link";
import {
  categoryPath,
  filterJobsForCategory,
  isKnownDistrict,
  isKnownProfession,
  type CategoryRef,
} from "@/lib/categories";
import { displayTitle } from "@/lib/display-title";
import { formatDate } from "@/lib/format";
import { inState, stateShort } from "@/lib/locative";
import type { Job } from "@/lib/jobs";
import { isPublicJob } from "@/lib/job-type";

/** Threshold below which a profession x state combination does not get its own text block. */
export const COMBO_NARRATIVE_MIN = 5;

const ordinal = (n: number) => {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  return `${n}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
};

function countBy(values: string[]) {
  const counts = new Map<string, number>();
  for (const value of values) {
    if (!value) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en"));
}

const CLOSING_SOON_DAYS = 14;

/**
 * Dedicated text for a profession x state page, generated from real data:
 * the state's rank for that profession, public/private mix, employers, towns,
 * closing dates, and an FAQ with numbers and internal links (other states, other professions).
 */
export function ComboNarrative({
  category,
  jobs,
  allJobs,
  allCategoryRefs,
}: {
  category: CategoryRef;
  jobs: Job[];
  allJobs: Job[];
  allCategoryRefs: CategoryRef[];
}) {
  const { profession, district } = category;
  if (category.kind !== "combo" || !profession || !district || jobs.length < COMBO_NARRATIVE_MIN) return null;
  const eligible = new Set(allCategoryRefs.map((ref) => ref.path));
  const label = `${profession} jobs`;
  const where = inState(district);

  const ofProfession = filterJobsForCategory(allJobs, profession, null);
  const byState = countBy(ofProfession.map((job) => job.district).filter(isKnownDistrict));
  const rank = byState.findIndex(([name]) => name === district) + 1;
  const share = ofProfession.length ? Math.round((jobs.length / ofProfession.length) * 100) : 0;
  const inDistrict = filterJobsForCategory(allJobs, null, district);
  const districtShare = inDistrict.length ? Math.round((jobs.length / inDistrict.length) * 100) : 0;

  const pub = jobs.filter(isPublicJob);
  const priv = jobs.length - pub.length;
  const employers = countBy(jobs.map((job) => job.company).filter(Boolean)).slice(0, 4);
  const cities = countBy(jobs.map((job) => job.city).filter((c) => Boolean(c) && c !== district)).slice(0, 3);
  // eslint-disable-next-line react-hooks/purity -- server component with time-based ISR, the clock is intended
  const now = Date.now();
  const recent = jobs.filter((job) => {
    const t = Date.parse(job.publishedAt);
    return !Number.isNaN(t) && t >= now - 7 * 86_400_000;
  }).length;
  const closing = jobs
    .filter((job) => {
      const t = job.expiresAt ? Date.parse(job.expiresAt) : NaN;
      return !Number.isNaN(t) && t >= now && t <= now + CLOSING_SOON_DAYS * 86_400_000;
    })
    .sort((a, b) => Date.parse(a.expiresAt as string) - Date.parse(b.expiresAt as string));
  const list = (items: Array<[string, number]>) => items.map(([n, c]) => `${n} (${c})`).join(", ");

  const paragraphs: string[] = [];
  paragraphs.push(
    `There ${jobs.length === 1 ? "is" : "are"} ${jobs.length} open ${jobs.length === 1 ? "job" : "jobs"} for ${profession.toLowerCase()} ${where}${rank > 0 ? `. This is the ${ordinal(rank)} state by number of ${profession.toLowerCase()} jobs on MedJobs, with ${share}% of the national total (${ofProfession.length})` : ""}. This profession makes up ${districtShare}% of all jobs ${where} (${inDistrict.length}).`,
  );
  paragraphs.push(
    `${pub.length > 0 ? `${pub.length} ${pub.length === 1 ? "job is" : "jobs are"} in the public sector` : "No jobs are in the public sector"}${priv > 0 ? `${pub.length > 0 ? " and " : ", "}${priv} ${priv === 1 ? "is" : "are"} with private, NGO or international employers` : ""}. ${employers.length ? `Employers with the most jobs: ${list(employers)}.` : ""}${cities.length ? ` Towns with the most jobs: ${list(cities)}.` : ""}${recent ? ` ${recent} ${recent === 1 ? "was" : "were"} published in the last 7 days.` : ""}`,
  );
  if (closing.length > 0) {
    const first = closing[0];
    paragraphs.push(
      `${closing.length} ${closing.length === 1 ? "job closes" : "jobs close"} within ${CLOSING_SOON_DAYS} days; the first is "${displayTitle(first.title, first)}" (${first.company}), closing on ${formatDate(first.expiresAt)}.`,
    );
  }

  const otherStates = byState
    .filter(([name]) => name !== district && eligible.has(categoryPath(profession, name)))
    .slice(0, 6)
    .map(([name, count]) => ({ label: stateShort(name), count, href: categoryPath(profession, name) }));
  const otherProfessions = countBy(inDistrict.map((job) => job.profession).filter(isKnownProfession))
    .filter(([name]) => name !== profession && eligible.has(categoryPath(name, district)))
    .slice(0, 6)
    .map(([name, count]) => ({ label: name, count, href: categoryPath(name, district) }));

  const faq = [
    {
      q: `Where are most ${label} ${where}?`,
      a: cities.length
        ? `The towns with the most open jobs are ${list(cities)}. The numbers change every time our sources are updated.`
        : `The jobs are spread across several towns in the state.`,
    },
    {
      q: `Which employers hire for ${label} ${where}?`,
      a: employers.length
        ? `Employers with the most jobs: ${list(employers)}. ${pub.length > 0 && priv > 0 ? `The list mixes public employers (${pub.length} jobs) with private, NGO and international employers (${priv}).` : pub.length > 0 ? "All of these jobs are with public employers." : "All of these jobs are with private, NGO or international employers."}`
        : "No employer stands out with several jobs.",
    },
    {
      q: `Are there federal or state government jobs for ${profession.toLowerCase()} ${where}?`,
      a:
        pub.length > 0
          ? `Yes: ${pub.length} open ${pub.length === 1 ? "job is" : "jobs are"} with public employers${closing.length ? `, ${closing.length} closing within ${CLOSING_SOON_DAYS} days` : ""}. Federal posts usually follow the CONMESS and CONHESS salary scales.`
          : "Not at the moment: the open jobs are with private, NGO or international employers. Check back soon, as public employers advertise in batches.",
    },
  ];

  return (
    <section className="border-t border-border bg-surface">
      <div className="page-container grid gap-8 py-10 lg:grid-cols-2">
        <div>
          <h2 className="text-xl font-extrabold">
            Working in {profession.toLowerCase()} {where}
          </h2>
          <div className="mt-4 space-y-3 text-sm leading-7 text-muted">
            {paragraphs.map((text) => (
              <p key={text.slice(0, 30)}>{text}</p>
            ))}
          </div>
        </div>
        <div>
          <h2 className="text-xl font-extrabold">Questions about {label} {where}</h2>
          <div className="mt-4 space-y-5">
            {faq.map((item) => (
              <div key={item.q}>
                <h3 className="font-bold">{item.q}</h3>
                <p className="mt-1 text-sm leading-6 text-muted">{item.a}</p>
              </div>
            ))}
          </div>
          {(otherStates.length > 0 || otherProfessions.length > 0) && (
            <div className="mt-6 space-y-4 text-sm">
              {otherStates.length > 0 && (
                <p>
                  <span className="font-extrabold">{profession} in other states:</span>{" "}
                  {otherStates.map((r, i) => (
                    <span key={r.href}>
                      {i > 0 && ", "}
                      <Link href={r.href} className="font-semibold text-primary hover:underline">
                        {r.label}
                      </Link>{" "}
                      ({r.count})
                    </span>
                  ))}
                </p>
              )}
              {otherProfessions.length > 0 && (
                <p>
                  <span className="font-extrabold">Other professions {where}:</span>{" "}
                  {otherProfessions.map((r, i) => (
                    <span key={r.href}>
                      {i > 0 && ", "}
                      <Link href={r.href} className="font-semibold text-primary hover:underline">
                        {r.label}
                      </Link>{" "}
                      ({r.count})
                    </span>
                  ))}
                </p>
              )}
            </div>
          )}
          <Link href="/salaries" className="mt-5 inline-flex text-sm font-bold text-primary hover:underline">
            See the CONMESS/CONHESS salary tables →
          </Link>
        </div>
      </div>
    </section>
  );
}
