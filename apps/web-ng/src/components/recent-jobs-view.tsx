import Link from "@/components/site-link";
import { Bell } from "lucide-react";
import { AlertForm } from "@/components/alert-form";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { CategoryPagination } from "@/components/category-page-view";
import { alertsEnabled } from "@/lib/feature-flags";
import { stateShort } from "@/lib/locative";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { JobCard } from "@/components/job-card";
import { categoryPath, listCategoryChips } from "@/lib/categories";
import type { Job } from "@/lib/jobs";
import {
  RECENT_PATH,
  buildRecentIntro,
  buildRecentItemListJsonLd,
  recentHeading,
  recentTotalPages,
  sliceRecentPage,
  type RecentSet,
} from "@/lib/recent-jobs";

/** /jobs/today: jobs from the last 48 h, 50 per page, light HTML (only cards and links). */
export function RecentJobsView({
  set,
  page = 1,
  allJobs,
}: {
  set: RecentSet;
  page?: number;
  allJobs: Job[];
}) {
  const totalPages = recentTotalPages(set.jobs.length);
  const pageJobs = sliceRecentPage(set.jobs, page);
  const jsonLd = buildRecentItemListJsonLd(set, pageJobs, page);
  const chips = listCategoryChips(allJobs, Number.POSITIVE_INFINITY);
  const professions = chips.filter((c) => c.kind === "profession").slice(0, 8);
  const states = chips.filter((c) => c.kind === "district").slice(0, 10);

  return (
    <>
      <Header />
      <main className="min-h-[70vh]">
        <section className="border-b border-border bg-surface py-8">
          <div className="page-container">
            <Breadcrumbs
              items={[
                { label: "Home", href: "/" },
                { label: "Jobs", href: "/jobs" },
                { label: "Jobs posted today", href: RECENT_PATH },
                ...(page > 1 ? [{ label: `Page ${page}` }] : []),
              ]}
            />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              {recentHeading(set)}
            </h1>
            {totalPages > 1 && (
              <p className="mt-2 text-sm font-semibold text-muted">
                Page {page} of {totalPages}
              </p>
            )}
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
              {buildRecentIntro(set)}
            </p>
          </div>
        </section>

        <div className="page-container grid min-w-0 grid-cols-[minmax(0,1fr)] gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section className="min-w-0 space-y-3">
            {pageJobs.map((job) => (
              <JobCard key={job.slug} job={job} />
            ))}
            <CategoryPagination basePath={RECENT_PATH} page={page} totalPages={totalPages} />
          </section>

          <aside className="space-y-4">
            {alertsEnabled() && (
              <div className="alert-card">
                <h2 className="flex items-center gap-2 font-extrabold">
                  <Bell size={18} /> Alert for new jobs
                </h2>
                <p className="mt-1.5 text-sm leading-6 text-muted">
                  Get new jobs for your profession and state by email.
                </p>
                <div className="mt-4">
                  <AlertForm enabled compact defaultDistrict="" defaultProfession="" />
                </div>
              </div>
            )}

            <div className="content-card p-5">
              <h2 className="font-extrabold">By profession</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {professions.map((item) => (
                  <li key={item.path}>
                    <Link href={item.path} className="font-semibold text-primary hover:underline">
                      {item.profession}
                    </Link>
                  </li>
                ))}
              </ul>
              {states.length > 0 && (
                <>
                  <h2 className="mt-5 font-extrabold">By state</h2>
                  <ul className="mt-3 space-y-2 text-sm">
                    {states.map((item) => (
                      <li key={item.path}>
                        <Link href={item.path} className="font-semibold text-primary hover:underline">
                          {stateShort(item.district ?? "")}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <Link
                href={categoryPath(null, null)}
                className="mt-5 block text-sm font-bold text-primary hover:underline"
              >
                See all jobs →
              </Link>
            </div>
          </aside>
        </div>
      </main>
      <Footer />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
    </>
  );
}
