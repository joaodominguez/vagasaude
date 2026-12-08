import type { Metadata } from "next";
import Image from "next/image";
import Link from "@/components/site-link";
import { notFound } from "next/navigation";
import { Bell } from "lucide-react";
import { AlertForm } from "@/components/alert-form";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { JobCard } from "@/components/job-card";
import { NewsCard } from "@/components/news-list-view";
import { categoryPath, listEligibleCategories } from "@/lib/categories";
import { getJobs } from "@/lib/jobs-data";
import {
  formatNewsDate,
  getArticle,
  listArticles,
  newsCategoryLabel,
  newsCategoryPath,
  newsOgImage,
  newsPath,
  relatedArticles,
  renderArticleHtml,
} from "@/lib/news";
import { alertsEnabled } from "@/lib/feature-flags";
import { inState } from "@/lib/locative";
import { absoluteUrl, SITE_NAME, SITE_URL, truncateMeta } from "@/lib/seo";

// Articles are files; the related-jobs block needs fresh data.
export const dynamic = "force-static";
export const revalidate = 3600;

type Params = Promise<{ slug: string }>;

export function generateStaticParams() {
  return listArticles().map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const article = getArticle((await params).slug);
  if (!article) return {};
  const url = newsPath(article.slug);
  const description = truncateMeta(article.description, 160);
  return {
    title: article.title,
    description,
    alternates: { canonical: url },
    robots: article.draft ? { index: false, follow: false } : { index: true, follow: true },
    authors: [{ name: article.author }],
    openGraph: {
      title: article.title,
      description,
      url,
      type: "article",
      siteName: SITE_NAME,
      locale: "en_NG",
      publishedTime: article.date,
      modifiedTime: article.updated ?? article.date,
      authors: [article.author],
      section: newsCategoryLabel(article.category),
      ...(article.image ? { images: [{ url: newsOgImage(article.image), width: 1200, height: 630, alt: article.imageAlt }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: article.title,
      description,
      ...(article.image ? { images: [{ url: newsOgImage(article.image), width: 1200, height: 630, alt: article.imageAlt }] } : {}),
    },
  };
}

export default async function NewsArticlePage({ params }: { params: Params }) {
  const article = getArticle((await params).slug);
  if (!article) notFound();

  const [html, allJobs] = await Promise.all([renderArticleHtml(article.body), getJobs()]);

  // Related jobs: profession and state (prefers both; otherwise relaxes the filter).
  const byPublished = [...allJobs].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const inProf = (job: (typeof allJobs)[number]) =>
    article.professions.length === 0 || article.professions.includes(job.profession);
  const inDist = (job: (typeof allJobs)[number]) =>
    article.districts.length === 0 || article.districts.includes(job.district);
  const strict = byPublished.filter((job) => inProf(job) && inDist(job));
  const relaxed = byPublished.filter(inProf);
  const relatedJobs = (strict.length > 0 ? strict : relaxed.length > 0 ? relaxed : byPublished).slice(0, 6);

  // Only link to landing pages that qualify (>= minimum number of jobs).
  const eligible = new Set(listEligibleCategories(allJobs).map((ref) => ref.path));
  const profession = article.professions[0] ?? null;
  const district = article.districts[0] ?? null;
  const jobsHref =
    [categoryPath(profession, district), categoryPath(profession, null), categoryPath(null, district)].find(
      (path) => path !== "/jobs" && eligible.has(path),
    ) ?? "/jobs";

  const related = relatedArticles(article);
  const url = absoluteUrl(newsPath(article.slug));
  const authorIsOrg = /^(medjobs|editorial|newsroom|the medjobs)/i.test(article.author);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    headline: article.title.slice(0, 110),
    description: article.description,
    datePublished: article.date,
    dateModified: article.updated ?? article.date,
    inLanguage: "en-NG",
    articleSection: newsCategoryLabel(article.category),
    author: authorIsOrg
      ? { "@type": "Organization", name: SITE_NAME, url: SITE_URL }
      : { "@type": "Person", name: article.author, url: SITE_URL },
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
      logo: { "@type": "ImageObject", url: absoluteUrl("/icon.svg") },
    },
    ...(article.image ? { image: [absoluteUrl(newsOgImage(article.image)), absoluteUrl(article.image)] } : {}),
  };

  const what = article.professions.length > 0 ? article.professions.join(", ") : "healthcare";

  return (
    <>
      <Header />
      <main className="page-container py-8 sm:py-12">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "News", href: "/news" },
            { label: newsCategoryLabel(article.category), href: newsCategoryPath(article.category) },
            { label: article.title },
          ]}
        />

        <article className="news-article">
          <header>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <Link href={newsCategoryPath(article.category)} className="tag tag-primary">
                {newsCategoryLabel(article.category)}
              </Link>
              {article.draft && <span className="tag tag-danger">Draft</span>}
            </div>
            <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-[-0.045em] sm:text-4xl">
              {article.title}
            </h1>
            <p className="mt-4 text-sm text-muted">
              By {article.author} · Published{" "}
              <time dateTime={article.date}>{formatNewsDate(article.date)}</time>
              {article.updated && article.updated !== article.date && (
                <>
                  {" "}
                  · Updated{" "}
                  <time dateTime={article.updated}>{formatNewsDate(article.updated)}</time>
                </>
              )}
            </p>
          </header>

          {article.image && (
            <figure className="mt-6">
              <Image
                src={article.image}
                alt={article.imageAlt ?? ""}
                width={1600}
                height={900}
                priority
                sizes="(min-width: 768px) 68ch, 100vw"
                unoptimized
                className="h-auto w-full rounded-2xl border border-border"
              />
              {article.imageCredit && (
                <figcaption className="mt-2 text-xs text-muted">
                  Photo:{" "}
                  {article.imageCreditUrl ? (
                    <a href={article.imageCreditUrl} target="_blank" rel="noopener noreferrer" className="underline">
                      {article.imageCredit}
                    </a>
                  ) : (
                    article.imageCredit
                  )}
                </figcaption>
              )}
            </figure>
          )}

          <aside aria-labelledby="key-points" className="content-card mt-6 border-primary/40 bg-primary-soft p-5">
            <h2 id="key-points" className="text-sm font-extrabold uppercase tracking-wider text-primary">
              Key points
            </h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-6">
              {article.summary.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </aside>

          <div className="news-prose" dangerouslySetInnerHTML={{ __html: html }} />

          {article.sources.length > 0 && (
            <section className="mt-10" aria-labelledby="sources">
              <h2 id="sources" className="text-lg font-extrabold">
                Sources
              </h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm">
                {article.sources.map((source) => (
                  <li key={source.url}>
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener"
                      className="font-semibold text-primary hover:underline"
                    >
                      {source.label}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </article>

        <section className="mt-12" aria-labelledby="related-jobs">
          <h2 id="related-jobs" className="section-title">
            {article.professions.length > 0 && article.professions.length <= 2
              ? `Open jobs: ${what.toLowerCase()}`
              : "Related open jobs"}
          </h2>
          {relatedJobs.length > 0 && (
            <div className="mt-6 grid min-w-0 gap-3 sm:grid-cols-2">
              {relatedJobs.map((job) => (
                <JobCard key={job.slug} job={job} />
              ))}
            </div>
          )}
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm font-bold">
            <Link href={jobsHref} className="text-primary hover:underline">
              {jobsHref === "/jobs" ? "See all jobs" : "See all jobs in this area"} →
            </Link>
          </div>
        </section>

        {alertsEnabled() && (
          <section className="alert-card mt-10 max-w-xl">
            <h2 className="flex items-center gap-2 font-extrabold">
              <Bell size={18} /> Get jobs by email
            </h2>
            <p className="mt-1.5 text-sm leading-6 text-muted">
              Create a free alert and get new {profession ? `${profession.toLowerCase()} ` : "healthcare "}jobs
              {district ? ` ${inState(district)}` : ""} as soon as they are published.
            </p>
            <div className="mt-4">
              <AlertForm compact defaultProfession={profession ?? ""} defaultDistrict={district ?? ""} />
            </div>
          </section>
        )}

        {related.length > 0 && (
          <section className="mt-12" aria-labelledby="more-news">
            <h2 id="more-news" className="section-title">
              More in {newsCategoryLabel(article.category)}
            </h2>
            <div className="mt-6 grid min-w-0 gap-4 sm:grid-cols-3">
              {related.map((item) => (
                <NewsCard key={item.slug} article={item} />
              ))}
            </div>
          </section>
        )}
      </main>
      <Footer />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </>
  );
}
