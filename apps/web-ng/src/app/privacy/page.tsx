import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { LegalOwnerList } from "@/components/legal-owner";
import { cmsPageMetadata, renderCmsPage } from "@/lib/cms-pages-render";
import { getLegal } from "@/lib/legal-data";
import { SITE_NAME } from "@/lib/seo";

const DESCRIPTION = `Privacy policy of ${SITE_NAME}: who controls your data, why we use it, lawful bases, recipients, retention periods and your rights under the Nigeria Data Protection Act 2023.`;

const FALLBACK_METADATA: Metadata = {
  title: "Privacy policy",
  description: DESCRIPTION,
  alternates: { canonical: "/privacy" },
  openGraph: {
    title: `Privacy policy | ${SITE_NAME}`,
    description: DESCRIPTION,
    url: "/privacy",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export function generateMetadata(): Metadata {
  return cmsPageMetadata("privacy", FALLBACK_METADATA);
}

export default async function PrivacyPage() {
  const cms = await renderCmsPage("privacy");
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
  const LOG_RETENTION = legal.logRetention;
  const UNCONFIRMED_RETENTION = legal.unconfirmedRetention;
  return (
    <>
      <Header />
      <main className="page-container py-14">
        <article className="prose-page">
          <p className="section-kicker">Transparency</p>
          <h1>Privacy policy</h1>
          <p>
            Last updated: {LEGAL_LAST_UPDATED}. This policy explains how
            personal data is handled on {SITE_NAME} under the Nigeria Data
            Protection Act 2023 (NDPA). The regulator is the Nigeria Data
            Protection Commission (NDPC).
          </p>

          <h2>1. Data controller</h2>
          <LegalOwnerList />
          <p>
            {SITE_NAME} is operated by {LEGAL_OWNER.name}, a company established
            in Portugal.
          </p>
          <p>
            For any question about your data, write to{" "}
            <a href={`mailto:${LEGAL_OWNER.email}`}>{LEGAL_OWNER.email}</a>.
          </p>

          <h2>2. What data we use, why, and on what basis</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Purpose</th>
                  <th>Data</th>
                  <th>Lawful basis</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    Email job alerts (a planned feature that is not yet
                    available): confirming your subscription and sending the
                    jobs that match the filters you choose.
                  </td>
                  <td>
                    Email address, chosen filters (state, profession, sector),
                    dates of subscription, confirmation and cancellation,
                    management token.
                  </td>
                  <td>
                    Your consent, confirmed in two steps (double opt-in).
                  </td>
                </tr>
                <tr>
                  <td>
                    Statistical analysis of how the site is used, so we can
                    improve it (Google Analytics through Google Tag Manager).
                    Only if you accept, and not switched on by default.
                  </td>
                  <td>
                    Identifiers in cookies, pages visited, interactions, device
                    and browser, approximate location.
                  </td>
                  <td>
                    Your consent, given by choosing &quot;Accept&quot; in the cookie
                    banner. Until you accept, Google Analytics sets no cookies.
                    You can withdraw consent at any time from &quot;Cookie
                    settings&quot;.
                  </td>
                </tr>
                <tr>
                  <td>
                    Security and running of the server: access logs, preventing
                    abuse and fraud.
                  </td>
                  <td>IP address, date and time, requested URL, user agent.</td>
                  <td>
                    Our legitimate interests in keeping the service secure and
                    preventing abuse.
                  </td>
                </tr>
                <tr>
                  <td>Replying to your messages and handling your requests.</td>
                  <td>Email address and the content of your message.</td>
                  <td>
                    Your request (taking steps at your request) and our legal
                    obligations.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            <strong>Our own statistics:</strong> we also collect anonymous,
            aggregated usage statistics, without cookies and without storing
            anything on your device. IP addresses are not kept. This data is
            used only to improve the service.
          </p>
          <p>
            <strong>Saved jobs and theme:</strong> these are stored only in
            your browser&apos;s local storage and are not sent to our servers.{" "}
            <strong>Applications:</strong> they are made on the websites of the
            employers that publish the jobs; {SITE_NAME} does not receive or keep
            CVs. When you leave for those websites, their own privacy notices
            apply.
          </p>
          <p>
            We do not take automated decisions that have legal effects on you,
            and we do not profile you beyond the job filter you set up
            yourself. We do not knowingly process sensitive personal data. The
            service is not directed at children. Giving your data for alerts is
            optional, but without an email address we cannot send them. Our
            emails measure opens and clicks so we can improve the service.
          </p>

          <h2>3. Recipients and service providers</h2>
          <p>
            We do not sell your data. We share it only with providers who act on
            our behalf or are needed to deliver the service, and with
            authorities when the law requires it:
          </p>
          <ul>
            <li>
              <strong>Our server hosting provider:</strong> hosts the server
              where alert data and logs are stored.
            </li>
            <li>
              <strong>Cloudflare, Inc. (United States):</strong> content
              delivery network (CDN) and site security. Connections pass through
              it, so it handles your IP address. Data may be transferred
              outside Nigeria, with appropriate safeguards.
            </li>
            <li>
              <strong>Our email delivery provider:</strong> sends transactional
              emails and alerts once that feature is available. Emails measure
              opens and clicks to improve the service. Data may be transferred
              outside Nigeria, with appropriate safeguards.
            </li>
            <li>
              <strong>Google (Google Analytics and Google Tag Manager):</strong>{" "}
              statistical analysis, only if you accept analytics cookies. This
              may involve transfers outside Nigeria. We do not use Google for
              advertising.
            </li>
          </ul>
          <p>
            More detail on cookies and third parties is in the{" "}
            <Link href="/cookies">cookie policy</Link>.
          </p>

          <h2>4. How long we keep data</h2>
          <ul>
            <li>
              <strong>Alerts:</strong> for as long as you stay subscribed. If
              you cancel, we keep the minimum needed (in blocked form) to deal
              with any dispute within the legal limitation periods and to avoid
              re-subscribing you; then the data is deleted. Unconfirmed
              subscriptions (where the double confirmation is not completed)
              are deleted after {UNCONFIRMED_RETENTION}.
            </li>
            <li>
              <strong>Analytics (only with your consent):</strong> cookies last
              up to 2 years or until you withdraw consent (see the cookie
              policy); data held by Google Analytics is kept according to the
              retention setting of the property. <strong>Our own statistics:</strong>{" "}
              aggregated counts only, with no personal data.
            </li>
            <li>
              <strong>Server logs (with IP addresses):</strong> {LOG_RETENTION}.
            </li>
            <li>
              <strong>Requests:</strong> for the time needed to handle them and,
              afterwards, for the limitation periods set by law.
            </li>
          </ul>

          <h2>5. Your rights</h2>
          <p>
            Under the NDPA you have rights over your personal data, which
            include the right to be informed, to access your data, to have it
            corrected or erased, to restrict or object to its processing, to
            data portability, and to withdraw your consent at any time without
            affecting the lawfulness of the earlier processing. To exercise a
            right, write to{" "}
            <a href={`mailto:${LEGAL_OWNER.email}`}>{LEGAL_OWNER.email}</a> and
            say which right you want to use. We may ask you to verify your
            identity. We aim to reply within one month.
          </p>
          <ul>
            <li>
              To cancel an alert, use the link in every alert email or the
              alert management page.
            </li>
            <li>
              To accept, refuse or withdraw consent for analytics cookies at any
              time, use &quot;Cookie settings&quot; in the footer.
            </li>
          </ul>

          <h2>6. Complaints</h2>
          <p>
            If you think your data is not being handled properly, you can
            complain to the Nigeria Data Protection Commission (NDPC):{" "}
            <a
              href="https://ndpc.gov.ng"
              target="_blank"
              rel="noopener noreferrer"
            >
              ndpc.gov.ng
            </a>
            .
          </p>

          <h2>7. Security</h2>
          <p>
            We use reasonable technical and organisational measures: encrypted
            connections (HTTPS), restricted access to data and to the admin
            area, and unique tokens to manage alerts.
          </p>

          <h2>8. Changes to this policy</h2>
          <p>
            We may update this policy to reflect changes in the law or in the
            service. The current version is always published here, with its
            date.
          </p>
        </article>
      </main>
      <Footer />
    </>
  );
}
