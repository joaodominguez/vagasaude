import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Footer } from "@/components/footer";
import { CookieSettingsButton } from "@/components/cookie-settings-button";
import { Header } from "@/components/header";
import { cmsPageMetadata, renderCmsPage } from "@/lib/cms-pages-render";
import { getLegal } from "@/lib/legal-data";
import { SITE_NAME } from "@/lib/seo";

const DESCRIPTION = `Cookie policy of ${SITE_NAME}: which cookies and local storage we use, what they are for, how long they last and how to accept or refuse analytics.`;

const FALLBACK_METADATA: Metadata = {
  title: "Cookie policy",
  description: DESCRIPTION,
  alternates: { canonical: "/cookies" },
  openGraph: {
    title: `Cookie policy | ${SITE_NAME}`,
    description: DESCRIPTION,
    url: "/cookies",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export function generateMetadata(): Metadata {
  return cmsPageMetadata("cookies", FALLBACK_METADATA);
}

export default async function CookiesPage() {
  const cms = await renderCmsPage("cookies");
  if (cms) {
    return (
      <>
        <Header />
        <main className="page-container py-14">{cms}</main>
        <Footer />
      </>
    );
  }
  const legal = getLegal();
  const LEGAL_LAST_UPDATED = legal.lastUpdated;
  const LEGAL_OWNER = legal.owner;
  return (
    <>
      <Header />
      <main className="page-container py-14">
        <article className="prose-page">
          <p className="section-kicker">Transparency</p>
          <h1>Cookie policy</h1>
          <p>Last updated: {LEGAL_LAST_UPDATED}.</p>

          <h2>1. What cookies are</h2>
          <p>
            Cookies are small files that a website saves on your device. This
            policy also covers similar technologies, such as your browser&apos;s
            local storage (localStorage). We set analytics cookies only if you
            accept them (prior consent, opt-in), and you can change your mind at
            any time from &quot;Cookie settings&quot; in the footer. We do not use
            advertising cookies.
          </p>

          <h2>2. Who is responsible</h2>
          <p>
            {LEGAL_OWNER.name}, which operates {SITE_NAME}; contact{" "}
            <a href={`mailto:${LEGAL_OWNER.email}`}>{LEGAL_OWNER.email}</a>. See
            the <Link href="/terms">terms of use</Link> and the{" "}
            <Link href="/privacy">privacy policy</Link>.
          </p>

          <h2>3. Strictly necessary cookies</h2>
          <p>
            These are needed for the site to work or to remember your
            preferences. They are not used for advertising or for statistical
            analysis.
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Purpose</th>
                  <th>Duration</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>os_consent</td>
                  <td>First-party cookie</td>
                  <td>
                    Stores your cookie choice (accept or refuse, version and
                    date) so we do not ask again.
                  </td>
                  <td>13 months (395 days)</td>
                </tr>
                <tr>
                  <td>Theme setting</td>
                  <td>First-party localStorage</td>
                  <td>Remembers the light or dark theme you chose.</td>
                  <td>Until you clear it</td>
                </tr>
                <tr>
                  <td>Saved jobs</td>
                  <td>First-party localStorage</td>
                  <td>
                    Keeps the jobs you mark as favourites in your browser. They
                    are not sent to our servers.
                  </td>
                  <td>Until you clear it</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            The admin area (restricted to the site owner) uses the browser&apos;s
            basic HTTP authentication and does not set session cookies for
            visitors.
          </p>
          <p>
            We also measure use of the site with our own anonymous, aggregated
            counter (counts per day only). It uses no cookies, stores nothing on
            your device and keeps no personal data, so it does not need
            consent.
          </p>

          <h2>4. Analytics cookies (only with your consent)</h2>
          <p>
            These let us measure how the site is used and improve it. They are
            set only if you choose &quot;Accept&quot; in the cookie banner. If you
            choose &quot;Refuse&quot; (or do not choose), Google Analytics sets no
            cookies on your device. We do not use advertising cookies.
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Provider</th>
                  <th>Purpose</th>
                  <th>Duration</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>_ga</td>
                  <td>Google Analytics 4 (Google)</td>
                  <td>Tells users apart, under a pseudonym, for statistics.</td>
                  <td>2 years</td>
                </tr>
                <tr>
                  <td>_ga_&lt;ID&gt;</td>
                  <td>Google Analytics 4</td>
                  <td>Keeps the session state.</td>
                  <td>2 years</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            The durations are those stated by the provider and may change. There
            are no advertising or ad-personalisation cookies: ad_storage,
            ad_user_data and ad_personalization are always denied.
          </p>
          <p>
            <strong>Google Consent Mode v2.</strong> The site declares all
            permissions as denied by default (analytics_storage, ad_storage,
            ad_user_data and ad_personalization), but it does not load any
            Google script before you accept (or at all if you refuse): your
            browser does not contact Google, and Google receives neither your IP
            address nor other technical data. Only when you choose
            &quot;Accept&quot; is Google Tag Manager loaded, analytics_storage granted
            and the cookies in the table set. If you withdraw consent, it goes
            back to denied and the tag is not loaded on later pages. Analytics
            is also off unless a Google Analytics ID has been configured for the
            site.
          </p>

          <h2>5. Third parties and transfers outside Nigeria</h2>
          <p>
            Google may process data in the United States or in other countries
            outside Nigeria (Google Analytics and Google Tag Manager). For
            analytics data this happens only if you accept analytics cookies.
            More information is in{" "}
            <a
              href="https://policies.google.com/privacy"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google&apos;s privacy policy
            </a>
            . Other parties that handle technical data (Cloudflare as CDN and
            our hosting provider) are described in the{" "}
            <Link href="/privacy">privacy policy</Link>; they do not set tracking
            cookies on your device.
          </p>

          <h2>6. How to accept, refuse or withdraw consent</h2>
          <p>
            You can change your mind at any time:{" "}
            <CookieSettingsButton className="link-button" /> (also in the footer
            of every page). If you refuse or withdraw consent, we stop sending
            events to Google Analytics and delete its cookies; your choice is
            kept for 13 months, after which we will ask you again.
          </p>
          <p>
            You can also block or delete cookies in your browser settings
            (Chrome, Firefox, Safari, Edge), bearing in mind that some features
            of the site may stop working.
          </p>

          <h2>7. More information</h2>
          <p>
            Guidance from the Nigeria Data Protection Commission:{" "}
            <a
              href="https://ndpc.gov.ng"
              target="_blank"
              rel="noopener noreferrer"
            >
              ndpc.gov.ng
            </a>
            . If you have any doubt, write to us at{" "}
            <a href={`mailto:${LEGAL_OWNER.email}`}>{LEGAL_OWNER.email}</a>.
          </p>
        </article>
      </main>
      <Footer />
    </>
  );
}
