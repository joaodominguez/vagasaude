import Link from "@/components/site-link";
import { Bell, ChevronLeft, ChevronRight } from "lucide-react";
import { AlertForm } from "@/components/alert-form";
import { GuideCta } from "@/components/guide-cta";
import { Breadcrumbs, type BreadcrumbItem } from "@/components/breadcrumbs";
import { CategoryInsights } from "@/components/category-insights";
import { ComboNarrative } from "@/components/combo-narrative";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { JobCard } from "@/components/job-card";
import type { Job } from "@/lib/jobs";
import {
  buildCategoryIntro,
  buildCategoryStats,
  buildItemListJsonLd,
  categoryPagePath,
  categoryPath,
  categoryTotalPages,
  relatedCategoryLinks,
  siblingDistrictLinks,
  sliceCategoryPage,
  type CategoryRef,
} from "@/lib/categories";
import { alertsEnabled } from "@/lib/feature-flags";
import { inState, stateShort } from "@/lib/locative";

/** `jobs` = all the jobs of the category; only the current `page` is rendered. */
export function CategoryPageView({
  category,
  jobs,
  page = 1,
  allCategoryRefs,
  allJobs,
}: {
  category: CategoryRef;
  jobs: Job[];
  page?: number;
  allCategoryRefs: CategoryRef[];
  allJobs?: Job[];
}) {
  const stats = buildCategoryStats(jobs);
  const intro = buildCategoryIntro(
    stats,
    category.profession,
    category.district,
  );
  const related = relatedCategoryLinks(allCategoryRefs, category);
  const siblings = siblingDistrictLinks(allCategoryRefs, category);
  const totalPages = categoryTotalPages(jobs.length);
  const pageJobs = sliceCategoryPage(jobs, page);
  const jsonLd = buildItemListJsonLd(category, pageJobs, page);

  const parentLinks: Array<{ href: string; label: string }> = [
    { href: "/jobs", label: "All jobs" },
  ];
  if (category.kind === "combo" && category.profession) {
    parentLinks.push({
      href: categoryPath(category.profession, null),
      label: category.profession,
    });
  }
  if (category.kind === "combo" && category.district) {
    parentLinks.push({
      href: categoryPath(null, category.district),
      label: stateShort(category.district),
    });
  }

  const crumbs: BreadcrumbItem[] = [
    { label: "Home", href: "/" },
    { label: "Jobs", href: "/jobs" },
  ];
  if (category.kind === "combo" && category.profession) {
    crumbs.push({
      label: category.profession,
      href: categoryPath(category.profession, null),
    });
  }
  crumbs.push({ label: category.title, href: category.path });
  if (page > 1) crumbs.push({ label: `Page ${page}` });

  return (
    <>
      <Header />
      <main className="min-h-[70vh]">
        <section className="border-b border-border bg-surface py-8">
          <div className="page-container">
            <Breadcrumbs items={crumbs} />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              {category.title}
            </h1>
            <p className="mt-2 text-sm font-semibold text-primary">
              {stats.count}{" "}
              {stats.count === 1 ? "open job" : "open jobs"}
              {totalPages > 1 && (
                <span className="text-muted">
                  {" "}
                  · page {page} of {totalPages}
                </span>
              )}
            </p>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
              {intro}
            </p>

            {parentLinks.length > 1 && (
              <nav className="mt-5 flex flex-wrap gap-2 text-sm" aria-label="Related categories">
                {parentLinks.map((link) => (
                  <Link prefetch={false} key={link.href} href={link.href} className="filter-chip">
                    {link.label}
                  </Link>
                ))}
              </nav>
            )}
          </div>
        </section>

        <div className="page-container grid min-w-0 grid-cols-[minmax(0,1fr)] gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section className="min-w-0 space-y-3">
            {pageJobs.map((job) => (
              <JobCard key={job.slug} job={job} />
            ))}
            <CategoryPagination
              basePath={category.path}
              page={page}
              totalPages={totalPages}
            />
          </section>

          <aside className="space-y-4">
            <div className="content-card p-5">
              <h2 className="font-extrabold">Summary</h2>
              <dl className="mt-4 space-y-3 text-sm">
                {stats.sectorCounts.map((item) => (
                  <div key={item.name} className="flex justify-between gap-3">
                    <dt className="text-muted">{item.name}</dt>
                    <dd className="font-semibold">{item.count}</dd>
                  </div>
                ))}
              </dl>
              {stats.topCompanies.length > 0 && (
                <>
                  <h3 className="mt-5 text-xs font-extrabold uppercase tracking-wider text-muted">
                    Employers
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-sm">
                    {stats.topCompanies.map((item) => (
                      <li key={item.name} className="flex justify-between gap-2">
                        <span className="truncate">{item.name}</span>
                        <span className="text-muted">{item.count}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>

            {alertsEnabled() && (
              <div className="alert-card">
                <h2 className="flex items-center gap-2 font-extrabold">
                  <Bell size={18} /> Alert for this category
                </h2>
                <p className="mt-1.5 text-sm leading-6 text-muted">
                  Get new{" "}
                  {category.profession
                    ? `${category.profession.toLowerCase()} jobs`
                    : "healthcare jobs"}{" "}
                  {category.district ? inState(category.district) : "in Nigeria"} by email.
                </p>
                <div className="mt-4">
                  <AlertForm
                    enabled
                    compact
                    defaultDistrict={category.district ?? ""}
                    defaultProfession={category.profession ?? ""}
                  />
                </div>
              </div>
            )}

            <GuideCta profession={category.profession ?? undefined} />

            {(siblings.length > 0 || related.length > 0) && (
              <div className="content-card p-5">
                <h2 className="font-extrabold">Explore more</h2>
                <ul className="mt-3 space-y-2 text-sm">
                  {(siblings.length > 0 ? siblings : related).map((item) => (
                    <li key={item.path}>
                      <Link
                        href={item.path}
                        className="font-semibold text-primary hover:underline"
                      >
                        {item.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </aside>
        </div>
        {page === 1 && (
          <CategoryInsights
            category={category}
            jobs={jobs}
            allCategoryRefs={allCategoryRefs}
          />
        )}
        {page === 1 && allJobs && (
          <ComboNarrative
            category={category}
            jobs={jobs}
            allJobs={allJobs}
            allCategoryRefs={allCategoryRefs}
          />
        )}
      </main>
      <Footer />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
    </>
  );
}

/** Window of page numbers around the current page, with the first and last always visible. */
function paginationWindow(page: number, totalPages: number) {
  const pages = new Set([1, totalPages]);
  for (let n = page - 2; n <= page + 2; n += 1) {
    if (n >= 1 && n <= totalPages) pages.add(n);
  }
  return [...pages].sort((a, b) => a - b);
}

export function CategoryPagination({
  basePath,
  page,
  totalPages,
}: {
  basePath: string;
  page: number;
  totalPages: number;
}) {
  if (totalPages <= 1) return null;
  const numbers = paginationWindow(page, totalPages);
  return (
    <nav
      className="flex flex-wrap items-center justify-center gap-2 pt-6 text-sm"
      aria-label="Pagination"
    >
      {page > 1 && (
        <Link prefetch={false}
          href={categoryPagePath(basePath, page - 1)}
          className="filter-chip inline-flex items-center gap-1"
          rel="prev"
        >
          <ChevronLeft size={16} /> Previous
        </Link>
      )}
      {numbers.map((n, index) => (
        <span key={n} className="inline-flex items-center gap-2">
          {index > 0 && n - numbers[index - 1] > 1 && (
            <span className="text-muted" aria-hidden="true">
              …
            </span>
          )}
          {n === page ? (
            <span className="filter-chip font-extrabold" aria-current="page">
              {n}
            </span>
          ) : (
            <Link prefetch={false} href={categoryPagePath(basePath, n)} className="filter-chip">
              {n}
            </Link>
          )}
        </span>
      ))}
      {page < totalPages && (
        <Link prefetch={false}
          href={categoryPagePath(basePath, page + 1)}
          className="filter-chip inline-flex items-center gap-1"
          rel="next"
        >
          Next <ChevronRight size={16} />
        </Link>
      )}
    </nav>
  );
}
