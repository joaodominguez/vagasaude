import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { LegalOwnerList } from "@/components/legal-owner";
import { cmsPageMetadata, renderCmsPage } from "@/lib/cms-pages-render";
import { getLegal } from "@/lib/legal-data";
import { SITE_NAME, SITE_URL } from "@/lib/seo";

const DESCRIPTION = `Terms of use and legal notice of ${SITE_NAME}: who runs the site, conditions of use, intellectual property, limits of liability and applicable law.`;

const FALLBACK_METADATA: Metadata = {
  title: "Terms of use and legal notice",
  description: DESCRIPTION,
  alternates: { canonical: "/terms" },
  openGraph: {
    title: `Terms of use | ${SITE_NAME}`,
    description: DESCRIPTION,
    url: "/terms",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export function generateMetadata(): Metadata {
  return cmsPageMetadata("note-legali", FALLBACK_METADATA);
}

export default async function LegalNoticePage() {
  const cms = await renderCmsPage("note-legali");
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
          <p className="section-kicker">Legal information</p>
          <h1>Terms of use and legal notice</h1>
          <p>Last updated: {LEGAL_LAST_UPDATED}.</p>

          <h2>1. Who runs the site</h2>
          <p>
            The website {SITE_URL.replace("https://", "")} (&quot;the Site&quot;) is
            run by:
          </p>
          <LegalOwnerList />
          <p>
            {SITE_NAME} is operated by {LEGAL_OWNER.name}, a company established
            in Portugal. To contact us, use the email address given above.
          </p>

          <h2>2. What the service is</h2>
          <p>
            {SITE_NAME} is a free healthcare jobs portal for Nigeria. We collect
            and organise job adverts published by third parties (hospitals,
            health employers, NGOs and international organisations, public
            bodies and other sources) to make them easier to browse.
          </p>
          <ul>
            <li>
              Jobs belong to the employers and publishers that post them. They
              alone are responsible for the content, accuracy and validity of
              their adverts.
            </li>
            <li>
              {SITE_NAME} is not a recruitment agency or an employer, takes no
              part in selection and does not guarantee that you will get a job.
            </li>
            <li>
              You always apply on the website of the employer that published the
              advert. The Site does not receive, keep or handle CVs.
            </li>
            <li>
              We never charge candidates and never ask for payment. If anyone
              asks you to pay to apply, to be shortlisted or to get a job, do
              not pay, and tell us.
            </li>
            <li>
              Although we refresh our sources regularly, a job may have closed or
              changed its conditions: always check the original advert, in
              particular the closing date.
            </li>
          </ul>

          <h2>3. Conditions of use</h2>
          <p>
            Using the Site is free. By using it you agree to do so lawfully, in
            good faith and in line with these terms. You must not:
          </p>
          <ul>
            <li>use the Site for unlawful purposes or in a way that harms others;</li>
            <li>
              extract the content in bulk or by automated means (scraping), or
              copy or reuse it commercially, without our prior written
              permission;
            </li>
            <li>
              introduce viruses or do anything that damages, overloads or
              impairs the Site;
            </li>
            <li>
              sign up other people&apos;s email addresses for alerts without their
              consent.
            </li>
          </ul>

          <h2>4. Intellectual property</h2>
          <p>
            The design, code, structure, original texts, logos and brand of{" "}
            {SITE_NAME} belong to the Site&apos;s owner or are used under licence,
            and are protected by copyright and trademark law. Names, logos and
            content of the employers that publish jobs belong to their owners
            and are shown only for information and to point to the original
            advert. If you own rights and believe that some content infringes
            them, write to the address above and we will look at your report
            promptly.
          </p>

          <h2>5. Limits of liability</h2>
          <ul>
            <li>
              We do not guarantee that the Site will always be available or free
              of errors, and we may suspend or change it without notice.
            </li>
            <li>
              We are not responsible for the accuracy, currency or lawfulness of
              third-party adverts, or for any loss arising from using them or
              from selection processes.
            </li>
            <li>
              The Site links to third-party websites whose content and policies
              we do not control and for which we take no responsibility.
            </li>
          </ul>

          <h2>6. Data protection and cookies</h2>
          <p>
            How personal data is handled is described in the{" "}
            <Link href="/privacy">privacy policy</Link>, and the use of cookies
            in the <Link href="/cookies">cookie policy</Link>.
          </p>

          <h2>7. Applicable law</h2>
          <p>
            These terms are governed by the laws that apply to the Site&apos;s
            operator, without affecting any mandatory consumer rights you may
            have under the laws of Nigeria. For requests or complaints, write to
            the address in section 1 or see the{" "}
            <Link href="/contact">contact page</Link>.
          </p>

          <h2>8. Changes</h2>
          <p>
            We may update these terms to reflect changes in the law or in the
            service. The version published on this page is the one that applies.
          </p>
        </article>
      </main>
      <Footer />
    </>
  );
}
