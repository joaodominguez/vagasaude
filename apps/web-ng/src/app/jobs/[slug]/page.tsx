import type { Metadata } from "next";
import Link from "@/components/site-link";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { ArrowLeft, Check, ExternalLink, MapPin, ShieldCheck } from "lucide-react";
import { AlertForm } from "@/components/alert-form";
import { GuideCta } from "@/components/guide-cta";
import { BreadcrumbJsonLd, Breadcrumbs, type BreadcrumbItem } from "@/components/breadcrumbs";
import { applyTrackingProps } from "@/lib/analytics";
import { CategoryPageView } from "@/components/category-page-view";
import { FavoriteButton } from "@/components/favorite-button";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { JobCard } from "@/components/job-card";
import { JobIcon } from "@/components/profession-icon";
import { JobSummary } from "@/components/job-summary";
import { JobSintesi } from "@/components/job-sintesi";
import { SocialAlertLinks } from "@/components/social-alert-links";
import { JobDescription } from "@/components/job-description";
import { SalaryInsight } from "@/components/salary-insight";
import { AdvertPayCard } from "@/components/advert-pay";
import { advertPay } from "@/lib/advert-pay";
import { SaveShareRow } from "@/components/share-buttons";
import {
  buildCategoryMetadata,
  categoryPath,
  toCategorySlug,
  filterJobsForCategory,
  isCategoryEligible,
  listEligibleCategories,
  resolveCategoryFromSegments,
  fallbackCategoryPath,
} from "@/lib/categories";
import type { Job } from "@/lib/jobs";
import { relatedJobs } from "@/lib/related-jobs";
import { getJob, getJobs } from "@/lib/jobs-data";
import { getDuplicateRedirectSlug } from "@/lib/job-store";
import { ApplyFollowUp } from "@/components/apply-follow-up";
import { JobViews } from "@/components/job-views";
import { buildJobMetadata, buildJobPostingJsonLd, jobUrl, SITE_NAME } from "@/lib/seo";
import { inState, stateShort } from "@/lib/locative";
import { formatDate } from "@/lib/format";
import { alertsEnabled } from "@/lib/feature-flags";
import { isPublicJob } from "@/lib/job-type";
import { displayTitle } from "@/lib/display-title";
import {
  announcedSalaryLabel,
  contractBesideType,
  deadlineLabel,
  distinctItems,
  publishedSentence,
  trimTruncatedExcerpt,
  isEvergreen,
} from "@/lib/job-display";
import { extractSchedule, jobFullText, specialtyFromTitle } from "@/lib/job-facts";
import { splitOffering } from "@/lib/job-sections";
import { findEmployer } from "@/lib/employers";
import { SOURCE_META } from "@/lib/sources";

/** Job boards we take full adverts from: the candidate applies on the board's own advert page. */
const BOARD_NAMES: Record<string, string> = { myjobmag: "MyJobMag", fuzu: "Fuzu", jobberman: "Jobberman" };

// force-static + revalidate: on-demand ISR (revalidate alone is not enough
// if the tree is treated as dynamic because of I/O).
export const dynamic = "force-static";
export const revalidate = 600;

type Params = Promise<{ slug: string }>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { slug } = await params;
  const allJobs = await getJobs();
  const category = resolveCategoryFromSegments(slug);
  if (
    category &&
    isCategoryEligible(allJobs, category.profession, category.district)
  ) {
    const jobs = filterJobsForCategory(
      allJobs,
      category.profession,
      category.district,
    );
    return buildCategoryMetadata(category, jobs.length, jobs);
  }

  const found = await getJob(slug);
  if (!found) return { title: "Job not found", robots: { index: false } };
  return buildJobMetadata(found.job, {
    expired: found.expired,
    canonicalSlug: found.canonicalSlug,
  });
}

export default async function JobSlugPage({ params }: { params: Params }) {
  const { slug } = await params;
  const allJobs = await getJobs();
  const category = resolveCategoryFromSegments(slug);

  if (
    category &&
    isCategoryEligible(allJobs, category.profession, category.district)
  ) {
    const jobs = filterJobsForCategory(
      allJobs,
      category.profession,
      category.district,
    );
    return (
      <CategoryPageView
        category={category}
        jobs={jobs}
        allCategoryRefs={listEligibleCategories(allJobs)}
      />
    );
  }

  // Slug reserved for a category without enough jobs: redirect to the filtered list.
  if (category) {
    redirect(fallbackCategoryPath(allJobs, category.profession, category.district));
  }

  const found = await getJob(slug);
  if (!found) {
    // Duplicate copy (e.g. aggregator copy of the employer's own job): permanent redirect to the original.
    const original = await getDuplicateRedirectSlug(slug);
    if (original) permanentRedirect(`/jobs/${original}`);
    notFound();
  }

  if (found.expired) {
    return <ExpiredJobView job={found.job} allJobs={allJobs} />;
  }

  return <ActiveJobView
      job={found.job}
      allJobs={allJobs}
      canonicalSlug={found.canonicalSlug}
    />;
}


function ActiveJobView({
  job,
  allJobs,
  canonicalSlug,
}: {
  job: Job;
  allJobs: Job[];
  canonicalSlug?: string;
}) {
  const related = relatedJobs(job, allJobs);

  // Republication of another job: no JobPosting (only the main job carries it).
  const jsonLd = canonicalSlug ? null : buildJobPostingJsonLd(job);
  const shareUrl = jobUrl(job.slug);
  const categoryLinks = buildJobCategoryLinks(job, allJobs);
  const back = buildBackLink(job, allJobs);
  const employer = findEmployer(allJobs, toCategorySlug(job.company || ""));

  const isPublic = isPublicJob(job);
  const title = displayTitle(job.title, job);
  const contract = contractBesideType(job);
  const salary = announcedSalaryLabel(job.salary);
  const similarPay = advertPay(job.profession, allJobs);
  const published = isEvergreen(job) ? "Open until filled" : publishedSentence(job.publishedAt);
  const deadline = deadlineLabel(job.expiresAt);
  const text = jobFullText(job);
  const schedule = extractSchedule(text, job.contract);
  const shiftChip = schedule && /shift|rotat|locum/i.test(schedule) ? "Shifts" : null;
  const specialty = specialtyFromTitle(job.title);

  // Description once; "What is offered" separately; requirements/responsibilities only if they add text.
  const excerpt = trimTruncatedExcerpt(job.description);
  const { blocks, offering } = splitOffering(excerpt.text);
  const requirements = distinctItems(job.requirements, job.description);
  const responsibilities = distinctItems(
    job.responsibilities,
    job.description,
    job.requirements,
  );
  // Short source name, for the link to the full advert.
  const sourceName = job.source
    ? SOURCE_META[job.source]?.name?.split(/\s+[—–]\s+/)[0]
    : undefined;
  const applyLabel =
    job.company && job.company.length <= 30
      ? `Apply on ${job.company}'s site`
      : "Apply on the employer's site";
  const alertScope = [job.profession, job.district].filter(Boolean).join(" · ");

  return (
    <>
      <Header />
      <main>
        <div className="page-container py-5 sm:py-8">
          {/* The visible breadcrumb gives way to a short link; the JSON-LD stays the same. */}
          <BreadcrumbJsonLd items={buildJobBreadcrumbs(job, allJobs)} />
          <Link href={back.href} className="job-back">
            <ArrowLeft size={16} aria-hidden="true" />
            {back.label}
          </Link>

          <div className="mt-3 grid min-w-0 gap-8 lg:grid-cols-[minmax(0,1fr)_22.5rem]">
            <article className="min-w-0">
              <header className="border-b border-border pb-7">
                <div className="flex min-w-0 items-start gap-3 sm:gap-4">
                  <JobIcon profession={job.profession} large />
                  <div className="min-w-0">
                    <h1 className="break-words text-2xl font-extrabold leading-tight tracking-[-0.04em] sm:text-4xl">
                      {title}
                    </h1>
                    <p className="mt-1.5 text-base font-semibold text-muted sm:text-lg">
                      {job.company}
                    </p>
                  </div>
                </div>
                <ul className="mt-5 flex flex-wrap items-center gap-2" aria-label="Job details">
                  {specialty && <li className="fact-chip fact-chip-primary">{specialty}</li>}
                  {job.city && (
                    <li className="fact-chip">
                      <MapPin size={14} aria-hidden="true" />
                      {job.city}
                    </li>
                  )}
                  <li className={isPublic ? "fact-chip fact-chip-public" : "fact-chip"}>
                    {isPublic ? "Public" : job.sector === "NGO & International" ? "NGO & International" : "Private"}
                  </li>
                  {contract && <li className="fact-chip">{contract}</li>}
                  {shiftChip && <li className="fact-chip">{shiftChip}</li>}
                  {deadline && <li className="fact-chip fact-chip-deadline">{deadline}</li>}
                  {salary && <li className="fact-chip fact-chip-salary">{salary}</li>}
                  {published && <li className="fact-chip">{published}</li>}
                </ul>
              </header>

              <div className="job-content">
                <JobSummary job={job} />
                <section>
                  <h2>About the job</h2>
                  <JobDescription blocks={blocks} />
                  {excerpt.truncated && (
                    <p className="job-excerpt-note">
                      This is an excerpt published by the source.{" "}
                      <a
                        href={job.applicationUrl}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                      >
                        Read the full advert{sourceName ? ` on ${sourceName}` : " at the source"}
                      </a>
                    </p>
                  )}
                </section>
                {requirements.length > 0 && (
                  <CheckList title="Requirements" items={requirements} />
                )}
                {responsibilities.length > 0 && (
                  <CheckList title="Responsibilities" items={responsibilities} />
                )}
                {offering.length > 0 && <CheckList title="What is offered" items={offering} />}
                <section>
                  <h2>How to apply</h2>
                  <ol className="apply-steps">
                    {buildApplySteps(isPublic).map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </section>
                {/* Short summary, after the description: at the top it pushed the job details down. */}
                <JobSintesi
                  job={job}
                  context={{
                    sourceName,
                    employerCount: employer?.jobs.length,
                    sameAreaCount: allJobs.filter(
                      (other) =>
                        other.slug !== job.slug &&
                        other.profession === job.profession &&
                        other.district === job.district,
                    ).length,
                  }}
                />
              </div>

              {(categoryLinks.length > 0 || employer) && (
                <section className="mt-9 border-t border-border pt-7" aria-labelledby="similar-jobs">
                  <h2 id="similar-jobs" className="text-xl font-extrabold tracking-[-0.03em]">
                    More similar jobs
                  </h2>
                  <div className="explore-links">
                    {categoryLinks.map((link) => (
                      <Link prefetch={false} key={link.href} href={link.href}>
                        {link.label}
                      </Link>
                    ))}
                    {employer && (
                      <Link prefetch={false} href={employer.path}>
                        More jobs at {employer.name} ({employer.jobs.length})
                      </Link>
                    )}
                  </div>
                </section>
              )}
            </article>

            <aside className="min-w-0 space-y-4">
              <div className="content-card apply-card space-y-3 p-5 lg:sticky lg:top-24 lg:z-10">
                <div className="hidden lg:block">
                  <a
                    href={job.applicationUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="button button-primary w-full text-center"
                    style={{ minHeight: "3.25rem", fontSize: "1rem" }}
                    {...applyTrackingProps(job, "sidebar")}
                  >
                    <span>{applyLabel}</span>
                    <ExternalLink size={16} className="shrink-0" aria-hidden="true" />
                  </a>
                </div>
                <JobViews slug={job.slug} />
                <ApplyFollowUp slug={job.slug} profession={job.profession} district={job.district} source={job.source ?? ""} />
                <SaveShareRow
                  slug={job.slug}
                  url={shareUrl}
                  title={title}
                  summary={`${job.company} · ${job.city}`}
                />
                <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted">
                  <ShieldCheck size={14} className="shrink-0 text-success" aria-hidden="true" />
                  {BOARD_NAMES[job.source ?? ""]
                    ? `Applications are made on ${BOARD_NAMES[job.source ?? ""]}, the job board where the employer published this advert.`
                    : "Applications are made on the employer\u2019s own website."}
                </p>
              </div>

              {job.salary?.trim() ? <SalaryInsight job={job} /> : null}

              {similarPay ? <AdvertPayCard pay={similarPay} siteName={SITE_NAME} /> : null}

              <div
                role="note"
                className="content-card border-amber-500/30 bg-amber-500/5 p-4 text-sm leading-6"
              >
                <p className="font-extrabold">Beware of job scams</p>
                <p className="mt-1 text-muted">
                  Never pay to apply for a job. Apply only on the employer&apos;s
                  official website.
                </p>
              </div>

              {alertsEnabled() ? (
                <div className="alert-card">
                  <h2 className="font-extrabold">Get jobs like this</h2>
                  <p className="mt-1.5 text-sm leading-6 text-muted">
                    {alertScope ? `${alertScope}. ` : ""}At most 2 emails a day.
                  </p>
                  <div className="mt-4">
                    <AlertForm
                      compact
                      defaultDistrict={job.district}
                      defaultProfession={job.profession}
                    />
                  </div>
                  <SocialAlertLinks className="mt-3" enabled />
                </div>
              ) : null}

              <GuideCta profession={job.profession} sector={job.sector} />
            </aside>
          </div>

          {related.length > 0 && (
            <section className="mt-12 border-t border-border pt-9">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="section-kicker">In the same area</span>
                  <h2 className="section-title">Related jobs</h2>
                </div>
                <Link
                  href={relatedJobsHref(job, allJobs)}
                  rel={relatedJobsHref(job, allJobs).startsWith("/jobs?") ? "nofollow" : undefined}
                  className="text-sm font-bold text-primary hover:underline"
                >
                  See more
                </Link>
              </div>
              <div className="mt-5 grid min-w-0 gap-3 sm:grid-cols-2">
                {related.map((item) => (
                  <JobCard key={item.slug} job={item} />
                ))}
              </div>
            </section>
          )}
        </div>
      </main>

      <div className="mobile-apply-bar fixed inset-x-0 bottom-0 z-40 flex items-center gap-2 border-t border-border bg-surface/95 p-3 backdrop-blur lg:hidden">
        <a
          href={job.applicationUrl}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="button button-primary flex-1"
          {...applyTrackingProps(job, "mobile")}
        >
          Apply <ExternalLink size={16} aria-hidden="true" />
        </a>
        <FavoriteButton slug={job.slug} size={20} className="detail-fav-button" />
      </div>
      <Footer />
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
    </>
  );
}

/** Generic steps (nothing invented): they depend only on who the employer is. */
function buildApplySteps(isPublic: boolean): string[] {
  return [
    "Prepare an up-to-date CV and, if the advert asks for it, your professional licence or registration number and certificates.",
    isPublic
      ? "Apply on the employer's official website (Apply button)."
      : "Apply on the employer's official website (Apply button). Never pay to apply.",
  ];
}

/** Short back link: "<Profession> in <state>" (existing landing page) or the full list. */
function buildBackLink(job: Job, allJobs: Job[]): { href: string; label: string } {
  if (job.district && isCategoryEligible(allJobs, job.profession, job.district)) {
    return {
      href: categoryPath(job.profession, job.district),
      label: `${job.profession} jobs ${inState(job.district)}`,
    };
  }
  if (isCategoryEligible(allJobs, job.profession, null)) {
    return { href: categoryPath(job.profession, null), label: `${job.profession} jobs` };
  }
  if (job.district && isCategoryEligible(allJobs, null, job.district)) {
    return { href: categoryPath(null, job.district), label: `Jobs ${inState(job.district)}` };
  }
  return { href: "/jobs", label: "All jobs" };
}

function ExpiredJobView({ job, allJobs }: { job: Job; allJobs: Job[] }) {
  const similar = relatedJobs(job, allJobs);
  const categoryLinks = buildJobCategoryLinks(job, allJobs);
  const closedOn = formatDate(job.expiresAt);

  return (
    <>
      <Header />
      <main>
        <div className="page-container py-7 sm:py-10">
          <Breadcrumbs items={buildJobBreadcrumbs(job, allJobs)} />

          <div role="status" className="content-card border-amber-500/30 bg-amber-500/5 p-5 sm:p-6">
            <p className="text-sm font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-200">
              This job has closed
            </p>
            <h1 className="mt-2 text-2xl font-extrabold tracking-[-0.04em] sm:text-3xl">
              {displayTitle(job.title, job)}
            </h1>
            <p className="mt-2 text-muted">
              {[job.company, job.city].filter(Boolean).join(" · ")}
              {closedOn ? ` · Closed ${closedOn}` : ""}
            </p>
            <p className="mt-4 text-sm leading-6 text-muted">
              This job is no longer open for applications. You can browse similar
              jobs below
              {job.profession ? ` for ${job.profession.toLowerCase()}` : ""}
              {job.district ? ` ${inState(job.district)}` : ""}.
            </p>
            {categoryLinks.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {categoryLinks.map((link) => (
                  <Link prefetch={false} key={link.href} href={link.href} className="filter-chip">
                    {link.label}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <section>
              <h2 className="section-title">Similar jobs</h2>
              {similar.length > 0 ? (
                <div className="mt-5 space-y-3">
                  {similar.map((item) => (
                    <JobCard key={item.slug} job={item} />
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-muted">
                  There are no similar open jobs at the moment.{" "}
                  <Link href="/jobs" className="font-bold text-primary">
                    See all jobs
                  </Link>
                </p>
              )}
            </section>
            <aside>
              {alertsEnabled() ? (
                <div className="alert-card">
                  <h2 className="font-extrabold">Create an alert</h2>
                  <p className="mt-1.5 text-sm leading-6 text-muted">
                    We email you when new jobs are posted.
                  </p>
                  <div className="mt-4">
                    <AlertForm
                      compact
                      defaultDistrict={job.district}
                      defaultProfession={job.profession}
                    />
                  </div>
                </div>
              ) : (
                <div className="content-card p-5 text-sm leading-6">
                  <h2 className="font-extrabold">Looking for more?</h2>
                  <p className="mt-1.5 text-muted">
                    Browse <Link href="/jobs" className="font-bold text-primary">all open jobs</Link> or
                    see <Link href="/recruitment" className="font-bold text-primary">recruitment notices</Link> from
                    public employers.
                  </p>
                </div>
              )}
            </aside>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}

function buildJobCategoryLinks(job: Job, allJobs: Job[]) {
  const links: Array<{ href: string; label: string }> = [];
  if (isCategoryEligible(allJobs, job.profession, null)) {
    links.push({
      href: categoryPath(job.profession, null),
      label: job.profession,
    });
  }
  if (job.district && isCategoryEligible(allJobs, null, job.district)) {
    links.push({
      href: categoryPath(null, job.district),
      label: stateShort(job.district),
    });
  }
  if (job.district && isCategoryEligible(allJobs, job.profession, job.district)) {
    links.push({
      href: categoryPath(job.profession, job.district),
      label: `${job.profession} ${inState(job.district)}`,
    });
  }
  links.push({ href: "/recruitment", label: "Recruitment notices" });
  links.push({ href: "/salaries", label: "Salaries in Nigeria" });
  return links;
}

/** Home > Jobs > profession > profession x state > job (existing landing pages only). */
function buildJobBreadcrumbs(job: Job, allJobs: Job[]): BreadcrumbItem[] {
  const items: BreadcrumbItem[] = [
    { label: "Home", href: "/" },
    { label: "Jobs", href: "/jobs" },
  ];
  if (isCategoryEligible(allJobs, job.profession, null)) {
    items.push({ label: job.profession, href: categoryPath(job.profession, null) });
    if (job.district && isCategoryEligible(allJobs, job.profession, job.district)) {
      items.push({
        label: stateShort(job.district),
        href: categoryPath(job.profession, job.district),
      });
    }
  } else if (job.district && isCategoryEligible(allJobs, null, job.district)) {
    items.push({ label: stateShort(job.district), href: categoryPath(null, job.district) });
  }
  items.push({ label: job.title });
  return items;
}

function CheckList({ title, items }: { title: string; items: string[] }) {
  return (
    <section>
      <h2>{title}</h2>
      <ul>
        {items.map((item) => (
          <li key={item}>
            <Check size={17} aria-hidden="true" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "See more": landing di categoria quando esiste (link interno indicizzabile). */
function relatedJobsHref(job: Job, allJobs: Job[]) {
  if (isCategoryEligible(allJobs, job.profession, job.district)) {
    return categoryPath(job.profession, job.district);
  }
  if (isCategoryEligible(allJobs, job.profession, null)) {
    return categoryPath(job.profession, null);
  }
  const qs = new URLSearchParams({ profession: job.profession });
  if (job.district) qs.set("state", job.district);
  return `/jobs?${qs.toString()}`;
}
