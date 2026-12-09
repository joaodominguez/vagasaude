import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { LOCALE } from "@/lib/format";
import { getJobs } from "@/lib/jobs-data";
import { cmsPageMetadata, renderCmsPage } from "@/lib/cms-pages-render";
import { getLegal } from "@/lib/legal-data";
import { SITE_NAME, SITE_URL } from "@/lib/seo";
import { JOB_SOURCES, type JobSourceMeta } from "@/lib/sources";

/**
 * Methodology page: the real sources we collect from, the rules we follow, and how to report a problem.
 * Text from the CMS (with {{sources_list}} supplied here); without the page in the CMS the JSX below applies.
 */
const PATH = "/how-we-collect-jobs";
const DESCRIPTION = `Where the jobs on ${SITE_NAME} come from: the hospitals, NGOs and official portals we check, the rules we follow when collecting adverts, and how to report a suspicious advert.`;

const FALLBACK_METADATA: Metadata = {
  title: "How we collect jobs",
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: { title: `How we collect jobs | ${SITE_NAME}`, description: DESCRIPTION, url: PATH, type: "website" },
};

export function generateMetadata(): Metadata {
  return cmsPageMetadata("how-we-collect-jobs", FALLBACK_METADATA);
}

// Daily figures: the page regenerates every hour (like /about).
export const revalidate = 3600;

const nf = new Intl.NumberFormat(LOCALE);

const isJobBoard = (source: JobSourceMeta) => /\bjob board\b/i.test(source.name);

const GROUPS: Array<{ key: string; label: string; match: (source: JobSourceMeta) => boolean }> = [
  { key: "public", label: "Public bodies and official portals", match: (s) => s.sector === "Public" && !isJobBoard(s) },
  { key: "private", label: "Private hospitals and health groups", match: (s) => s.sector === "Private" && !isJobBoard(s) },
  { key: "ngo", label: "NGOs and international organisations", match: (s) => s.sector === "NGO & International" && !isJobBoard(s) },
  { key: "board", label: "Job boards (full adverts, from public feeds or with the board\u2019s permission)", match: isJobBoard },
];

function SourcesList({ counts }: { counts: Map<string, number> }) {
  return (
    <>
      {GROUPS.map((group) => {
        const items = JOB_SOURCES.filter(group.match);
        if (items.length === 0) return null;
        return (
          <section key={group.key}>
            <h3>{group.label}</h3>
            <ul>
              {items.map((item) => {
                const count = counts.get(item.id) ?? 0;
                return (
                  <li key={item.id}>
                    <a href={item.url} rel="nofollow noopener" target="_blank">
                      {item.name}
                    </a>
                    {item.status === "paused"
                      ? ": currently paused (the site blocks automated access, and we do not work around that)"
                      : count > 0
                        ? `: ${nf.format(count)} open ${count === 1 ? "job" : "jobs"}`
                        : ""}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </>
  );
}

export default async function MethodologyPage() {
  const legal = getLegal();
  const jobs = await getJobs();
  const counts = new Map<string, number>();
  for (const job of jobs) if (job.source) counts.set(job.source, (counts.get(job.source) ?? 0) + 1);
  const list = <SourcesList counts={counts} />;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: `How we collect jobs | ${SITE_NAME}`,
    url: `${SITE_URL}${PATH}`,
    inLanguage: "en-NG",
    description: DESCRIPTION,
    about: { "@id": `${SITE_URL}/#organization` },
    publisher: { "@type": "Organization", name: legal.parentBrand.name, url: legal.parentBrand.url },
  };

  const cms = await renderCmsPage("how-we-collect-jobs", { jsonLd, components: { sources_list: list } });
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
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
          <p className="section-kicker">Methodology</p>
          <h1>How we collect jobs</h1>
          <p>
            {SITE_NAME} does not publish adverts of its own. It gathers healthcare vacancies that hospitals, public
            bodies, NGOs and international organisations post on their own websites, and puts them in one place, with
            filters for profession and state. Right now there are <strong>{nf.format(jobs.length)}</strong> open jobs
            on the site.
          </p>

          <h2>Where the jobs come from</h2>
          <p>
            These are the sources we check. Where a source has open jobs today, the number is shown. New sources are
            added over time.
          </p>
          {list}

          <h2>The rules we follow</h2>
          <ul>
            <li>
              <strong>We respect robots.txt.</strong> Before fetching any page we check the website&apos;s robots.txt and
              skip anything it does not allow.
            </li>
            <li>
              <strong>We go gently.</strong> We leave at least 2 seconds between requests to the same website, so we do
              not overload it.
            </li>
            <li>
              <strong>We identify ourselves.</strong> Our collector uses an honest user agent, not a disguise. The one
              exception is Fuzu, which gave us permission to use its listings: its site only opens in a normal browser,
              so we read it in one, slowly, like a visitor.
            </li>
            <li>
              <strong>No bypassing.</strong> We do not log in to restricted areas, do not solve or bypass captchas, and
              do not get around any other access control.
            </li>
            <li>
              <strong>You apply where the advert was published.</strong> Every job links to the employer&apos;s own
              application page or, for adverts taken from a job board (MyJobMag, Fuzu, Jobberman), to that advert on the
              job board. We do not receive CVs or applications.
            </li>
            <li>
              <strong>We never charge candidates and never ask for payment.</strong> Nor should any genuine employer.
            </li>
          </ul>

          <h2>How often we update</h2>
          <p>
            We check our sources regularly. New jobs appear in the lists soon after the source publishes them; jobs that
            the source withdraws or that pass their closing date leave the lists. A job that has just closed shows a
            clear &quot;This job has closed&quot; notice for a short time, then its page is removed.
          </p>

          <h2>What we do with adverts</h2>
          <ul>
            <li>
              <strong>One advert, one page:</strong> if the same job appears more than once, we show a single page.
            </li>
            <li>
              <strong>Closing dates:</strong> we show the closing date only when the advert gives it. If the advert gives
              none, we do not invent one.
            </li>
            <li>
              <strong>Recruitment exercises:</strong> notices that cover many posts at once (for example from a federal
              commission) are shown as notices on the <Link href="/recruitment">recruitment page</Link>, with a link to
              the official source. They are not listed as single jobs.
            </li>
            <li>
              <strong>Salaries:</strong> we show a salary only when the advert states it.
            </li>
          </ul>

          <h2>Avoiding scams</h2>
          <ul>
            <li>Never pay to apply, to be shortlisted, to get a form or to get an appointment letter.</li>
            <li>
              Genuine government bodies use <strong>.gov.ng</strong> addresses and universities use{" "}
              <strong>.edu.ng</strong>. Check the web address before you enter any details.
            </li>
            <li>
              The website of the Federal Civil Service Commission is <strong>fedcivilservice.gov.ng</strong>.{" "}
              <strong>fcsc.gov.ng</strong> is not the Commission&apos;s domain.
            </li>
            <li>Be careful with blogs and social media posts that offer &quot;application forms&quot; for a fee.</li>
          </ul>

          <h2>We are not the employer</h2>
          <p>
            We do not select candidates and do not receive CVs. You always apply on the employer&apos;s website (or on the job board that published the advert), which
            stays the reference for requirements and deadlines. More in <Link href="/how-it-works">How it works</Link>{" "}
            and <Link href="/about">About us</Link>.
          </p>

          <h2>Corrections, removals and suspicious adverts</h2>
          <p>
            Spotted a mistake in an advert, a suspicious advert, or are you the employer and want us to remove a job?
            Write to <a href={`mailto:${legal.owner.email}`}>{legal.owner.email}</a> with the link to the page.
          </p>
          <p className="text-sm text-muted">Last updated: {legal.lastUpdated}.</p>
        </article>
      </main>
      <Footer />
    </>
  );
}
