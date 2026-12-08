import Link from "@/components/site-link";
import type { Job } from "@/lib/jobs";
import {
  categoryPath,
  isKnownDistrict,
  isKnownProfession,
  type CategoryRef,
} from "@/lib/categories";
import { articlesForCategory, newsPath } from "@/lib/news";
import { inState, stateShort } from "@/lib/locative";

const DAY_MS = 86_400_000;

function countBy(values: string[], limit: number) {
  const counts = new Map<string, number>();
  for (const value of values) {
    if (!value) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en"))
    .slice(0, limit);
}

/** Jobs published in the last `days` days (static page: computed at build/ISR time). */
function countRecentJobs(jobs: Job[], days: number) {
  const since = Date.now() - days * DAY_MS;
  return jobs.filter((job) => {
    const t = Date.parse(job.publishedAt);
    return !Number.isNaN(t) && t >= since;
  }).length;
}

/**
 * Own content of the landing page (page 1): where the jobs are (with links to the
 * profession x state landings), who is hiring, and an FAQ. No salary benchmarks:
 * only salaries printed in the adverts are counted.
 */
export function CategoryInsights({
  category,
  jobs,
  allCategoryRefs,
}: {
  category: CategoryRef;
  jobs: Job[];
  allCategoryRefs: CategoryRef[];
}) {
  const eligible = new Set(allCategoryRefs.map((ref) => ref.path));
  const linkIfEligible = (
    profession: string | null,
    district: string | null,
  ) => {
    const path = categoryPath(profession, district);
    return eligible.has(path) ? path : undefined;
  };
  const news = articlesForCategory(category.profession, category.district);
  const recent = countRecentJobs(jobs, 7);
  const withSalary = jobs.filter((job) => job.salary).length;
  const employers = countBy(
    jobs.map((job) => job.company),
    8,
  );
  const what = category.profession ? `${category.profession} jobs` : "healthcare jobs";
  const where = category.district ? inState(category.district) : "in Nigeria";

  // Where they are: profession -> states; state -> professions; combo -> towns.
  const places =
    category.kind === "profession"
      ? countBy(
          jobs.map((job) => job.district).filter(isKnownDistrict),
          40,
        ).map(([name, count]) => ({
          name: stateShort(name),
          count,
          href: linkIfEligible(category.profession, name),
        }))
      : category.kind === "district"
        ? countBy(
            jobs.map((job) => job.profession).filter(isKnownProfession),
            20,
          ).map(([name, count]) => ({
            name,
            count,
            href: linkIfEligible(name, category.district),
          }))
        : countBy(
            jobs.map((job) => job.city),
            15,
          )
            .filter(([, count]) => count >= 2)
            .map(([name, count]) => ({
              name,
              count,
              href: undefined as string | undefined,
            }));
  const placesTitle =
    category.kind === "profession"
      ? `${category.profession} jobs by state`
      : category.kind === "district"
        ? `Professions hiring ${where}`
        : `Towns with ${what} ${where}`;

  const topEmployers = employers
    .slice(0, 3)
    .map(([name]) => name)
    .join(", ");

  const faq = [
    {
      q: `How many ${what} are there ${where}?`,
      a: `There ${jobs.length === 1 ? "is" : "are"} currently ${jobs.length.toLocaleString("en-NG")} open ${jobs.length === 1 ? "job" : "jobs"}${recent ? `, ${recent} of which ${recent === 1 ? "was" : "were"} published in the last 7 days` : ""}. The list is updated several times a day from the websites of employers and recruiters.`,
    },
    topEmployers && {
      q: `Who is hiring ${category.profession ? `in ${category.profession}` : "in healthcare"} ${where}?`,
      a: `The employers with the most open jobs are ${topEmployers}.`,
    },
    {
      q: "Do these jobs show a salary?",
      a: withSalary
        ? `${withSalary} ${withSalary === 1 ? "job states" : "jobs state"} the pay in the advert. We only show the salary printed by the employer and never estimate one. Federal government jobs normally follow the CONMESS and CONHESS salary scales.`
        : "Most adverts do not state the pay, and we never estimate it. Federal government jobs normally follow the CONMESS and CONHESS salary scales.",
    },
    {
      q: "How do I apply?",
      a: "Open the job and press Apply: applications are made directly on the employer's or recruiter's website. MedJobs never charges candidates, and no genuine employer asks for payment to be considered for a job.",
    },
  ].filter(Boolean) as Array<{ q: string; a: string }>;

  return (
    <section className="border-t border-border bg-surface">
      <div className="page-container grid gap-8 py-10 lg:grid-cols-2">
        <div>
          {places.length > 0 && (
            <>
              <h2 className="text-xl font-extrabold">{placesTitle}</h2>
              <ul className="mb-8 mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                {places.map((place) => (
                  <li key={place.name} className="flex justify-between gap-3">
                    {place.href ? (
                      <Link
                        href={place.href}
                        className="font-semibold text-primary hover:underline"
                      >
                        {place.name}
                      </Link>
                    ) : (
                      <span>{place.name}</span>
                    )}
                    <span className="text-muted">{place.count}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {employers.length > 0 && (
            <>
              <h2 className="text-xl font-extrabold">Who is hiring</h2>
              <ul className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                {employers.map(([name, count]) => (
                  <li key={name} className="flex justify-between gap-3">
                    <span className="truncate">{name}</span>
                    <span className="text-muted">{count}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <div>
          <h2 className="text-xl font-extrabold">Frequently asked questions</h2>
          <div className="mt-4 space-y-5">
            {faq.map((item) => (
              <div key={item.q}>
                <h3 className="font-bold">{item.q}</h3>
                <p className="mt-1 text-sm leading-6 text-muted">{item.a}</p>
              </div>
            ))}
          </div>
          {news.length > 0 && (
            <div className="mt-6">
              <h2 className="text-xl font-extrabold">Related guides and news</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {news.map((article) => (
                  <li key={article.slug}>
                    <Link href={newsPath(article.slug)} className="font-semibold text-primary hover:underline">
                      {article.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Link
            href="/salaries"
            className="mt-5 inline-flex text-sm font-bold text-primary hover:underline"
          >
            See the CONMESS/CONHESS salary tables →
          </Link>
        </div>
      </div>
    </section>
  );
}
