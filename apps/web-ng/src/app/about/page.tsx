import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { LOCALE } from "@/lib/format";
import { getJobs } from "@/lib/jobs-data";
import { cmsPageMetadata, renderCmsPage } from "@/lib/cms-pages-render";
import { getLegal } from "@/lib/legal-data";
import { getPortals } from "@/lib/cms-pages";
import { SITE_NAME, SITE_URL } from "@/lib/seo";
import { districts } from "@/lib/taxonomies";

/** About page: who is behind the site (trust signal). Figures are computed from today's data. */
const DESCRIPTION = `${SITE_NAME} is a free, English-language healthcare jobs portal for Nigeria. Each job links to the employer\'s own application page. Who we are, how we work and how to contact us.`;

const FALLBACK_METADATA: Metadata = {
  title: "About us",
  description: DESCRIPTION,
  alternates: { canonical: "/about" },
  openGraph: {
    title: `About us | ${SITE_NAME}`,
    description: DESCRIPTION,
    url: "/about",
    type: "website",
  },
};

export function generateMetadata(): Metadata {
  return cmsPageMetadata("chi-siamo", FALLBACK_METADATA);
}

// Daily figures: the page regenerates every hour (the build-time prerender has no data, see package-web-ng.sh).
export const revalidate = 3600;

const SISTER_URL = "https://schooljobs.ng";

const nf = new Intl.NumberFormat(LOCALE);

export default async function AboutPage() {
  const legal = getLegal();
  const LEGAL_OWNER = legal.owner;
  const PARENT_BRAND = legal.parentBrand;
  const PORTALS = getPortals().filter((portal) => portal.url !== SITE_URL && portal.url !== SISTER_URL);
  const jobs = await getJobs();
  const sources = new Set(jobs.map((job) => job.source).filter(Boolean)).size;
  // Only real states (some jobs have "Nigeria" as a national location).
  const known = new Set<string>(districts);
  const states = new Set(jobs.map((job) => job.district).filter((d): d is string => !!d && known.has(d))).size;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    name: `About us | ${SITE_NAME}`,
    url: `${SITE_URL}/about`,
    inLanguage: "en-NG",
    about: { "@id": `${SITE_URL}/#organization` },
    publisher: {
      "@type": "Organization",
      name: PARENT_BRAND.name,
      url: PARENT_BRAND.url,
      legalName: PARENT_BRAND.legalName,
      taxID: PARENT_BRAND.taxId,
      address: { "@type": "PostalAddress", ...PARENT_BRAND.address },
    },
  };

  const cms = await renderCmsPage("chi-siamo", { jsonLd });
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
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
          />
          <p className="section-kicker">About us</p>
          <h1>About {SITE_NAME}</h1>
          <p>
            {SITE_NAME} is a free healthcare jobs portal for Nigeria, in plain
            English. It gathers vacancies from hospitals, public bodies, NGOs
            and international organisations, and every job links to the
            employer&apos;s own application page. It is a sister site of{" "}
            <a href={SISTER_URL}>SchoolJobs Nigeria</a>, which does the same for
            education jobs. Both are part of{" "}
            <a href={PARENT_BRAND.url}>{PARENT_BRAND.name}</a>.
          </p>

          <h2>{SITE_NAME} today</h2>
          <ul>
            <li>
              <strong>{nf.format(jobs.length)}</strong>
              {" open jobs"}
            </li>
            <li>
              <strong>{nf.format(sources)}</strong>
              {" sources checked"}
            </li>
            <li>
              <strong>{nf.format(states)}</strong>
              {" states and the FCT with at least one job"}
            </li>
          </ul>

          <h2>What we do and what we do not do</h2>
          <p>
            We look for adverts on official and employer websites, make them
            easy to compare (profession, state, sector, closing date) and remove
            the ones that have closed. We do not write the adverts, do not select
            candidates and do not receive CVs: you always apply on the
            employer&apos;s own page, which stays the reference for requirements
            and deadlines. We never charge candidates and never ask for payment.
            Details are in <Link href="/how-it-works">How it works</Link> and{" "}
            <Link href="/how-we-collect-jobs">How we collect jobs</Link>.
          </p>

          {PORTALS.length > 0 ? (
            <>
              <h2>Other portals in the group</h2>
              <ul>
                {PORTALS.map((portal) => (
                  <li key={portal.url}>
                    <a href={portal.url}>{portal.name}</a>
                  </li>
                ))}
              </ul>
            </>
          ) : null}

          <h2>Who is behind it</h2>
          <p>
            {PARENT_BRAND.name} is a brand of {LEGAL_OWNER.name} (Portuguese tax
            number {PARENT_BRAND.taxId}), based at {LEGAL_OWNER.address}.
          </p>
          <p>
            To report a mistake in an advert, a suspicious advert, or for any
            other question, write to{" "}
            <a href={`mailto:${LEGAL_OWNER.email}`}>{LEGAL_OWNER.email}</a> or see
            the <Link href="/contact">contact page</Link>. Legal information is
            in the <Link href="/terms">terms of use</Link> and the{" "}
            <Link href="/privacy">privacy policy</Link>.
          </p>
        </article>
      </main>
      <Footer />
    </>
  );
}
