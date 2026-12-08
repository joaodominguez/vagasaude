import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { LegalOwnerList } from "@/components/legal-owner";
import { cmsPageMetadata, renderCmsPage } from "@/lib/cms-pages-render";
import { getLegal } from "@/lib/legal-data";
import { SITE_NAME } from "@/lib/seo";

const DESCRIPTION = `Contact ${SITE_NAME}: report a job or a suspicious advert, make a data protection request, or get in touch as an employer or publisher.`;

const FALLBACK_METADATA: Metadata = {
  title: "Contact us",
  description: DESCRIPTION,
  alternates: { canonical: "/contact" },
  openGraph: {
    title: `Contact us | ${SITE_NAME}`,
    description: DESCRIPTION,
    url: "/contact",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export function generateMetadata(): Metadata {
  return cmsPageMetadata("contatti", FALLBACK_METADATA);
}

export default async function ContactPage() {
  const cms = await renderCmsPage("contatti");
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
  const LEGAL_OWNER = legal.owner;
  return (
    <>
      <Header />
      <main className="page-container py-14">
        <article className="prose-page">
          <p className="section-kicker">Contact</p>
          <h1>Contact us</h1>
          <p>
            For any request about {SITE_NAME}, write to{" "}
            <a href={`mailto:${LEGAL_OWNER.email}`}>{LEGAL_OWNER.email}</a>. We
            read every message, but replies may take a few days.
          </p>

          <h2>What we can help with</h2>
          <ul>
            <li>
              <strong>Reporting a job:</strong> a closed advert, wrong details,
              or content you want removed. Always include the link to the page.
            </li>
            <li>
              <strong>Reporting a suspicious advert:</strong> anything that asks
              for payment, or looks like a scam. Send us the link and we will
              check it and remove it if needed.
            </li>
            <li>
              <strong>Personal data:</strong> using your rights under the Nigeria
              Data Protection Act 2023 (access, correction, erasure, objection).
              See the <Link href="/privacy">privacy policy</Link>.
            </li>
            <li>
              <strong>Employers and publishers:</strong> correction requests or
              ideas for working together.
            </li>
          </ul>
          <p>
            {SITE_NAME} is not a recruitment agency: we do not receive CVs or
            applications. To apply, use the link to the original advert.
          </p>

          <h2>Who runs the site</h2>
          <LegalOwnerList />
          <p>
            More details are in the <Link href="/terms">terms of use</Link>.
          </p>
        </article>
      </main>
      <Footer />
    </>
  );
}
