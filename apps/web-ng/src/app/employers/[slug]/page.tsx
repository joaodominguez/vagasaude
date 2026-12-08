import type { Metadata } from "next";
import Link from "@/components/site-link";
import { notFound, redirect } from "next/navigation";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { JobCard } from "@/components/job-card";
import { EMPLOYER_JOBS_SHOWN, employerStats, findEmployer, hasAnyJobs } from "@/lib/employers";
import { displayTitle } from "@/lib/display-title";
import { formatDate } from "@/lib/format";
import { getJobs } from "@/lib/jobs-data";
import { stateShort } from "@/lib/locative";
import { SITE_NAME, truncateMeta } from "@/lib/seo";
import {
  employerFaqItems,
  employerIntroText,
  employerSector,
  employerStates,
  officialJobsLink,
  upcomingDeadlines,
} from "../helpers";

export const dynamic = "force-static";
export const revalidate = 600;

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const employer = findEmployer(await getJobs(), slug);
  if (!employer) return { title: "Employer not found", robots: { index: false } };
  const count = employer.jobs.length;
  const sector = employerSector(employer.jobs);
  const state = employerStates(employer.jobs).main;
  const title = `${employer.name}: ${count} ${count === 1 ? "job" : "jobs"} and vacancies`;
  const description = truncateMeta(
    `${count} ${count === 1 ? "job" : "jobs"} at ${employer.name} (${sector}${state ? `, ${state}` : ""}): open vacancies, closing dates and the official application link. Updated regularly on ${SITE_NAME}.`,
    160,
  );
  return {
    title,
    description,
    alternates: { canonical: employer.path },
    robots: { index: true, follow: true },
    openGraph: { title, description, url: employer.path, type: "website", siteName: SITE_NAME, locale: "en_NG" },
  };
}

export default async function EmployerPage({ params }: { params: Params }) {
  const { slug } = await params;
  const allJobs = await getJobs();
  const employer = findEmployer(allJobs, slug);
  if (!employer) {
    if (hasAnyJobs(allJobs, slug)) redirect("/employers");
    notFound();
  }
  const stats = employerStats(employer, allJobs);
  const faq = employerFaqItems(employer.name, SITE_NAME, stats);
  const sector = employerSector(employer.jobs);
  const states = employerStates(employer.jobs);
  const official = officialJobsLink(employer.jobs);
  const deadlines = upcomingDeadlines(employer.jobs, 30);
  const nextDeadline = deadlines[0];
  if (nextDeadline) {
    faq.splice(faq.length - 1, 0, {
      q: `When does the next ${employer.name} vacancy close?`,
      a: `The next one to close among the open jobs is "${displayTitle(nextDeadline.title, nextDeadline)}", on ${formatDate(nextDeadline.expiresAt)}. In total ${deadlines.length} ${deadlines.length === 1 ? "job closes" : "jobs close"} in the next 30 days. The closing date is the one given by the source: always check it on the original advert.`,
    });
  }
  if (official) {
    faq.splice(faq.length - 1, 0, {
      q: `Where do I find the official website to apply to ${employer.name}?`,
      a: `${official.label}: ${official.url}. Always apply through the official channel named in the advert.`,
    });
  }
  const shown = employer.jobs.slice(0, EMPLOYER_JOBS_SHOWN);

  return (
    <>
      <Header />
      <main className="min-h-[70vh]">
        <section className="border-b border-border bg-surface py-8">
          <div className="page-container">
            <Breadcrumbs
              items={[
                { label: "Home", href: "/" },
                { label: "Employers", href: "/employers" },
                { label: employer.name, href: employer.path },
              ]}
            />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              {employer.name}: jobs
            </h1>
            <p className="mt-2 text-sm font-semibold text-primary">
              {stats.count} open {stats.count === 1 ? "job" : "jobs"}
              {deadlines.length > 0 ? ` · ${deadlines.length} closing within 30 days` : ""}
            </p>
            <p className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className="tag tag-primary">{sector}</span>
              {states.main && (
                <span className="tag">
                  {states.count > 1
                    ? `${states.main} and ${states.count - 1} other ${states.count - 1 === 1 ? "state" : "states"}`
                    : states.main}
                </span>
              )}
            </p>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
              {employerIntroText(employer.name, SITE_NAME, stats)}
            </p>
            {official && (
              <p className="mt-3 text-sm">
                <a href={official.url} rel="noopener nofollow" target="_blank" className="font-semibold text-primary hover:underline">
                  {official.label} →
                </a>
              </p>
            )}
            <nav className="mt-5 flex flex-wrap gap-2 text-sm" aria-label="Professions with open jobs">
              {stats.professions.map((item) =>
                item.href ? (
                  <Link prefetch={false} key={item.label} href={item.href} className="filter-chip">
                    {item.label} · {item.count}
                  </Link>
                ) : (
                  <span key={item.label} className="filter-chip">
                    {item.label} · {item.count}
                  </span>
                ),
              )}
            </nav>
          </div>
        </section>

        <div className="page-container grid min-w-0 grid-cols-[minmax(0,1fr)] gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section className="min-w-0 space-y-3">
            <h2 className="section-title">Latest jobs</h2>
            {shown.map((job) => (
              <JobCard key={job.slug} job={job} />
            ))}
            {stats.count > shown.length && (
              <p className="pt-2 text-sm text-muted">
                Showing the {shown.length} latest of {stats.count} jobs. See the others by profession:{" "}
                {stats.professions
                  .filter((item) => item.href)
                  .map((item, index, list) => (
                    <span key={item.label}>
                      <Link href={item.href!} className="font-semibold text-primary hover:underline">
                        {item.label}
                      </Link>
                      {index < list.length - 1 ? ", " : "."}
                    </span>
                  ))}
              </p>
            )}

            <section className="pt-8">
              <h2 className="section-title">Frequently asked questions</h2>
              <div className="mt-4 space-y-5">
                {faq.map((item) => (
                  <div key={item.q}>
                    <h3 className="font-extrabold">{item.q}</h3>
                    <p className="mt-1 text-sm leading-7 text-muted">{item.a}</p>
                  </div>
                ))}
              </div>
            </section>
          </section>

          <aside className="space-y-6">
            {deadlines.length > 0 && (
              <div className="rounded-2xl border border-border bg-surface p-5">
                <h2 className="font-extrabold">Closing soon</h2>
                <ul className="mt-3 space-y-2 text-sm">
                  {deadlines.slice(0, 5).map((job) => (
                    <li key={job.slug}>
                      <Link href={`/jobs/${job.slug}`} prefetch={false} className="font-semibold hover:text-primary">
                        {displayTitle(job.title, job)}
                      </Link>
                      <span className="block text-xs text-muted">Closes on {formatDate(job.expiresAt)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {stats.districts.length > 0 && (
              <div className="rounded-2xl border border-border bg-surface p-5">
                <h2 className="font-extrabold">Where it is hiring</h2>
                <ul className="mt-3 space-y-1.5 text-sm">
                  {stats.districts.map((item) => (
                    <li key={item.label} className="flex justify-between gap-3">
                      {item.href ? (
                        <Link href={item.href} className="font-semibold hover:text-primary">
                          {stateShort(item.label)}
                        </Link>
                      ) : (
                        <span>{stateShort(item.label)}</span>
                      )}
                      <span className="text-muted">{item.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </aside>
        </div>
      </main>
      <Footer />
    </>
  );
}
