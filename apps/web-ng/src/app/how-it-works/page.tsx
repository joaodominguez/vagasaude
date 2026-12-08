import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { alertsEnabled } from "@/lib/feature-flags";
import { cmsPageMetadata, renderCmsPage } from "@/lib/cms-pages-render";
import { SITE_NAME } from "@/lib/seo";

const DESCRIPTION = `How ${SITE_NAME} gathers healthcare jobs in Nigeria, how to search, and where you apply. We never charge candidates.`;

const FALLBACK_METADATA: Metadata = {
  title: "How it works",
  description: DESCRIPTION,
  alternates: { canonical: "/how-it-works" },
  openGraph: {
    title: `How it works | ${SITE_NAME}`,
    description: DESCRIPTION,
    url: "/how-it-works",
    type: "website",
  },
};

export function generateMetadata(): Metadata {
  return cmsPageMetadata("come-funziona", FALLBACK_METADATA);
}

const FAQ = [
  {
    q: `Is ${SITE_NAME} a recruitment agency?`,
    a: "No. We are a job board: we gather healthcare vacancies published by hospitals, public bodies, NGOs and international organisations. You always apply on the employer's own website.",
  },
  {
    q: "How do I apply for a job?",
    a: `Open the job on ${SITE_NAME}, check the details and use the apply button. It takes you to the page of the employer that published the advert. We do not send CVs and we do not handle applications.`,
  },
  {
    q: "Do I have to pay to apply?",
    a: "No. We never charge candidates and never ask for payment, and no genuine employer should either. If anyone asks you to pay to apply, to be shortlisted or to get a job, do not pay, and report it to us.",
  },
  {
    q: "Where do the jobs come from?",
    a: "From the career pages of hospitals and health organisations, from NGO and international organisation job sites, and from official recruitment notices. The full list is on the page How we collect jobs. We refresh the sources regularly and remove jobs that have closed.",
  },
  {
    q: "How can I tell a genuine advert from a scam?",
    a: "Check that the advert is on the employer's own website, or on an official government domain (.gov.ng) or university domain (.edu.ng). Never pay for forms, shortlists or appointment letters. Note that the Federal Civil Service Commission's website is fedcivilservice.gov.ng, not fcsc.gov.ng.",
  },
  {
    q: "Why do I only see healthcare jobs?",
    a: "That is the focus of the site: doctors, nurses and midwives, pharmacists, laboratory scientists, radiographers, community health workers, public health and programme roles, and health administration. This keeps the search quicker and less noisy. Education jobs are on our sister site, SchoolJobs Nigeria.",
  },
  {
    q: "Is the information correct?",
    a: "We do our best to tidy up the title, location and profession, but the employer's original advert is the reference. If you find a mistake, check the original advert first, especially for closing dates and requirements.",
  },
] as const;

export default async function HowItWorksPage() {
  const cms = await renderCmsPage("come-funziona");
  if (cms) {
    return (
      <>
        <Header />
        <main className="page-container py-14">{cms}</main>
        <Footer />
      </>
    );
  }
  return (
    <>
      <Header />
      <main className="page-container py-14">
        <article className="prose-page mx-auto max-w-3xl">
          <p className="section-kicker">Transparency</p>
          <h1>How it works</h1>
          <p>
            {SITE_NAME} exists to save time for people looking for healthcare
            jobs in Nigeria: a simple, up-to-date site with filters that make
            sense for the sector.
          </p>

          <h2>In 3 steps</h2>
          <ol className="mt-4 list-decimal space-y-3 pl-5 text-[0.98rem] leading-7 text-muted">
            <li>
              <strong className="text-foreground">Search</strong> by
              profession, state or keyword.
            </li>
            <li>
              <strong className="text-foreground">Read</strong> the advert and
              check the location, sector and requirements.
            </li>
            <li>
              <strong className="text-foreground">Apply</strong> on the
              employer&apos;s website: we are only the bridge.
            </li>
          </ol>

          <h2>Frequently asked questions</h2>
          <div className="mt-4 space-y-5">
            {FAQ.map((item) => (
              <section key={item.q}>
                <h3 className="text-lg font-extrabold tracking-[-0.02em]">
                  {item.q}
                </h3>
                <p className="mt-1.5 text-[0.98rem] leading-7 text-muted">
                  {item.a}
                </p>
              </section>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap gap-3">
            <Link href="/jobs" className="button button-primary">
              Browse jobs
            </Link>
            {alertsEnabled() ? (
              <Link href="/alerts" className="button button-secondary">
                Create a job alert
              </Link>
            ) : (
              <Link href="/news" className="button button-secondary">
                Read our guides
              </Link>
            )}
          </div>
        </article>
      </main>
      <Footer />
    </>
  );
}
