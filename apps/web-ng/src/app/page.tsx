import Link from "@/components/site-link";
import { ArrowRight, BriefcaseMedical } from "lucide-react";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { AlertForm } from "@/components/alert-form";
import { SocialAlertLinks } from "@/components/social-alert-links";
import { JobIcon } from "@/components/profession-icon";
import { JobCard } from "@/components/job-card";
import { ExerciseCard } from "@/components/exercise-card";
import { NigeriaJobsMap } from "@/components/nigeria-jobs-map";
import { Partners } from "@/components/partners";
import { NOTICE_SOURCES } from "@/lib/sources";
import { SearchForm } from "@/components/search-form";
import { categoryPath, isCategoryEligible, listCategoryChips } from "@/lib/categories";
import { getJobs } from "@/lib/jobs-data";
import { professions } from "@/lib/jobs";
import { formatNewsDate, listArticles, newsCategoryLabel, newsPath, newsThumb } from "@/lib/news";
import { isSitemapJob } from "@/lib/indexable";
import { RECENT_PATH, entryTime, listRecentJobs, recentLinkLabel } from "@/lib/recent-jobs";
import { buildHomeMetadata, SISTER_SITE } from "@/lib/seo";
import { freshnessLabel, homePaths, listHomeAreas } from "@/lib/home-sections";
import { employerPath } from "@/lib/employers";
import { alertsEnabled } from "@/lib/feature-flags";
import { exerciseStatus, listExercises, sortExercises } from "@/lib/recruitment";
import { stateShort } from "@/lib/locative";

// Soft expiry aligned with the jobs data cache (ingest every 2 minutes or so).
export const revalidate = 120;

export async function generateMetadata() {
  const jobs = await getJobs();
  return buildHomeMetadata(jobs.length);
}

export default async function Home() {
  const jobs = await getJobs();
  const alerts = alertsEnabled();
  // Only jobs in the jobs sitemap (indexable), newest first: direct links for Googlebot.
  const recentJobs = jobs
    .filter((job) => isSitemapJob(job))
    .sort((a, b) => {
      const byEntry = entryTime(b) - entryTime(a);
      if (byEntry !== 0) return byEntry;
      return a.title.localeCompare(b.title, "en");
    })
    .slice(0, 12);
  const todaySet = listRecentJobs(jobs);
  const districtCounts = jobs.reduce<Record<string, number>>((acc, job) => {
    const key = job.district || "Nigeria";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
  // All profession and state landings (internal links for Google).
  const categoryChips = listCategoryChips(jobs, Number.POSITIVE_INFINITY);
  const latestNews = listArticles().slice(0, 3);
  const exercises = sortExercises(listExercises()).filter((e) => exerciseStatus(e) !== "closed");
  const professionCategories = categoryChips.filter((c) => c.kind === "profession");
  const districtCategories = categoryChips.filter((c) => c.kind === "district");
  const areas = listHomeAreas(jobs);
  const { publicPath, privatePath, ngoPath } = homePaths(jobs);
  const sourceCount = new Set(jobs.map((job) => job.source).filter(Boolean)).size;
  const freshness = freshnessLabel(jobs);
  const nf = new Intl.NumberFormat("en-NG");
  const jobWord = (n: number) => (n === 1 ? "job" : "jobs");

  const routes = [
    {
      key: "public",
      title: "Public sector",
      count: publicPath.count,
      text: "Federal and state teaching hospitals, medical centres and health boards. Many posts are filled through recruitment exercises with a fixed deadline.",
      employers: publicPath.employers,
      href: "/jobs?sector=Public",
      cta: "See public sector jobs",
    },
    {
      key: "private",
      title: "Private",
      count: privatePath.count,
      text: "Private hospitals, clinics and laboratories hiring directly, with the employer's own apply page.",
      employers: privatePath.employers,
      href: "/jobs?sector=Private",
      cta: "See private sector jobs",
    },
    {
      key: "ngo",
      title: "NGO and international",
      count: ngoPath.count,
      text: "Health programmes run by international and local organisations, such as clinical, M&E, MEAL and programme roles.",
      employers: ngoPath.employers,
      href: "/jobs?sector=NGO+%26+International",
      cta: "See NGO jobs",
    },
  ];

  return (
    <>
      <Header />
      <main>
        <section className="hero-section">
          <div className="page-container relative z-10">
            <div className="mx-auto max-w-4xl text-center">
              <span className="eyebrow">
                <BriefcaseMedical size={15} />
                Healthcare jobs in Nigeria
              </span>
              <h1 className="hero-title">
                Your next <b>healthcare</b> job
                <br className="hidden sm:block" /> in Nigeria starts here.
              </h1>
              <p className="hero-copy">
                Hospital, clinic and NGO jobs from official employer pages, with a link to apply on the employer&apos;s own site.
              </p>
            </div>

            <div className="mx-auto mt-8 max-w-[52rem]">
              <SearchForm />
              {jobs.length > 0 && (
                <p className="trust-line" aria-label="The site in numbers">
                  <span>
                    <b>{nf.format(jobs.length)}</b> open {jobWord(jobs.length)}
                  </span>
                  {sourceCount > 1 && (
                    <span>
                      <b>{sourceCount}</b> sources, from teaching hospitals to NGOs
                    </span>
                  )}
                  {freshness && <span className="live-dot">{freshness}</span>}
                </p>
              )}
              <nav className="popular-links" aria-label="Popular searches">
                {professions.slice(0, 6).map((profession) => {
                  const href = isCategoryEligible(jobs, profession, null)
                    ? categoryPath(profession, null)
                    : `/jobs?profession=${encodeURIComponent(profession)}`;
                  return (
                    <Link prefetch={false} key={profession} href={href}>
                      {profession}
                    </Link>
                  );
                })}
              </nav>
            </div>
          </div>
        </section>

        {areas.length > 0 && (
          <section className="page-container pt-14 sm:pt-16">
            <div className="home-head">
              <div>
                <span className="section-kicker">By field</span>
                <h2 className="section-title">What field are you in?</h2>
              </div>
              <Link href="/jobs" className="home-more">
                All professions <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
            <div className="area-grid">
              {areas.map((area) => (
                <Link key={area.key} href={area.href} className="area-card" prefetch={false}>
                  <JobIcon profession={area.iconProfession} />
                  <span className="min-w-0">
                    <strong>{area.label}</strong>
                    <span className="area-count">
                      {nf.format(area.count)} {jobWord(area.count)}
                    </span>
                    <span className="area-desc">{area.description}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="page-container py-14 sm:py-16">
          <div className="home-head">
            <div>
              <span className="section-kicker">Updated every day</span>
              <h2 className="section-title">Latest jobs</h2>
            </div>
            <Link href={RECENT_PATH} className="home-more">
              {recentLinkLabel(todaySet)} <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>

          {recentJobs.length > 0 ? (
            <div className="grid min-w-0 gap-3 md:grid-cols-2">
              {recentJobs.map((job) => (
                <JobCard key={job.slug} job={job} />
              ))}
            </div>
          ) : (
            <div className="content-card px-6 py-12 text-center">
              <h3 className="text-lg font-extrabold">We are collecting the first jobs</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
                No jobs are published right now. Meanwhile, see the open federal and state recruitment exercises.
              </p>
              <Link className="button button-primary mt-6 inline-flex" href="/recruitment">
                See recruitment
              </Link>
            </div>
          )}
          <p className="mt-5 text-sm">
            <Link href="/jobs" className="home-more">
              See all {nf.format(jobs.length)} {jobWord(jobs.length)} <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </p>
        </section>

        {exercises.length > 0 && (
          <section className="page-container pb-14 sm:pb-16">
            <div className="home-head">
              <div>
                <span className="section-kicker">Public sector hiring</span>
                <h2 className="section-title">Recruitment exercises</h2>
                <p className="mt-2 max-w-2xl text-sm text-muted">
                  Hospitals and health agencies often recruit in batches. Each summary links to the official advert; we never ask for fees.
                </p>
              </div>
              <Link href="/recruitment" className="home-more">
                All recruitment <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
            <div className="grid min-w-0 gap-3 md:grid-cols-2">
              {exercises.slice(0, 4).map((exercise) => (
                <ExerciseCard key={exercise.slug} exercise={exercise} />
              ))}
            </div>
          </section>
        )}

        {alerts && (
          <section id="alerts" className="page-container pb-14 sm:pb-16">
            <div className="alert-band">
              <div>
                <span className="alert-band-kicker">Free alerts</span>
                <h2>Get new jobs before everyone else</h2>
                <p>Choose a profession and a state. We write at most twice a day and you can unsubscribe in one click.</p>
                <SocialAlertLinks onDark className="mt-3" enabled />
              </div>
              <AlertForm band enabled />
            </div>
          </section>
        )}

        {jobs.length > 0 && (
          <section className="page-container pb-14 sm:pb-16">
            <div className="home-head">
              <div>
                <span className="section-kicker">By state</span>
                <h2 className="section-title">Jobs across Nigeria</h2>
              </div>
              <Link href="/jobs" className="home-more">
                All states <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
            <NigeriaJobsMap counts={districtCounts} total={jobs.length} />
          </section>
        )}

        <Partners
          activeSourceIds={[
            ...jobs.map((job) => job.source ?? ""),
            // FCC adverts live in /recruitment (exercises), not in jobs: shown while one is open.
            ...(exercises.some((e) => [e.officialUrl, ...e.newsSources.map((n) => n.url)].some((u) => u.includes("fcc.gov.ng")))
              ? ["fcc-recruitment"]
              : []),
          ]}
          extraSources={NOTICE_SOURCES}
          intro="We collect the adverts of {n} hospitals, public bodies, international organisations and job boards."
        />

        <section className="page-container pb-14 sm:pb-16">
          <div className="home-head">
            <div>
              <span className="section-kicker">Public, private or NGO</span>
              <h2 className="section-title">Three routes into healthcare work</h2>
            </div>
          </div>
          <div className="paths-grid">
            {routes.map((route) => (
              <div key={route.key} className="path-card">
                <h3>
                  {route.title} <span>{nf.format(route.count)} {jobWord(route.count)}</span>
                </h3>
                <p>{route.text}</p>
                {route.employers.length > 0 && (
                  <div className="mini-list">
                    {route.employers.map((employer) => (
                      <Link prefetch={false} key={employer.slug} href={employerPath(employer.slug)}>
                        {employer.name} <span>{employer.jobs.length}</span>
                      </Link>
                    ))}
                  </div>
                )}
                <Link href={route.href} className="home-more">
                  {route.cta} <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            ))}
          </div>
        </section>

        <section className="page-container pb-14 sm:pb-16">
          <div className="home-head">
            <div>
              <span className="section-kicker">Pay</span>
              <h2 className="section-title">What do health workers earn?</h2>
              <p className="mt-2 max-w-2xl text-sm text-muted">
                Federal CONMESS and CONHESS tables from the 2024 NSIWC circulars, plus the N70,000 minimum wage, each with its source.
              </p>
            </div>
            <Link href="/salaries" className="home-more">
              See the salary tables <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </section>

        {latestNews.length > 0 && (
          <section className="page-container pb-14 sm:pb-16">
            <div className="home-head">
              <div>
                <span className="section-kicker">Guides</span>
                <h2 className="section-title">Registration, pay and hiring explained</h2>
              </div>
              <Link href="/news" className="home-more">
                All guides <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
            <div className="news-grid">
              {latestNews.map((article) => (
                <Link key={article.slug} href={newsPath(article.slug)} prefetch={false}>
                  {article.image && (
                    <span className="news-grid-img">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={newsThumb(article.image)} alt="" width={640} height={360} loading="lazy" decoding="async" />
                    </span>
                  )}
                  <span className="news-grid-body">
                    <small>
                      {newsCategoryLabel(article.category)} ·{" "}
                      <time dateTime={article.date}>{formatNewsDate(article.date)}</time>
                    </small>
                    <strong>{article.title}</strong>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="page-container pb-14 sm:pb-16">
          <div className="content-card flex flex-wrap items-center justify-between gap-4 p-6">
            <div className="max-w-2xl">
              <h2 className="text-lg font-extrabold">Work in education?</h2>
              <p className="mt-1 text-sm leading-6 text-muted">
                Our sister site {SISTER_SITE.name} lists teaching and school jobs across Nigeria.
              </p>
            </div>
            <a href={SISTER_SITE.url} className="button button-secondary" rel="noopener">
              Visit {SISTER_SITE.name}
            </a>
          </div>
        </section>

        {categoryChips.length > 0 && (
          <section id="about" className="page-container pb-14 sm:pb-16">
            <span className="section-kicker">Categories</span>
            <h2 className="section-title">Explore by profession and state</h2>
            {professionCategories.length > 0 && (
              <>
                <h3 className="mt-6 text-sm font-extrabold uppercase tracking-wider text-muted">By profession</h3>
                <div className="explore-links">
                  {professionCategories.map((category) => (
                    <Link prefetch={false} key={category.path} href={category.path}>
                      {category.profession}
                    </Link>
                  ))}
                </div>
              </>
            )}
            {districtCategories.length > 0 && (
              <>
                <h3 className="mt-6 text-sm font-extrabold uppercase tracking-wider text-muted">By state</h3>
                <div className="explore-links">
                  {districtCategories.map((category) => (
                    <Link prefetch={false} key={category.path} href={category.path}>
                      {stateShort(category.district ?? "")}
                    </Link>
                  ))}
                </div>
              </>
            )}
          </section>
        )}
      </main>
      <Footer />
    </>
  );
}
