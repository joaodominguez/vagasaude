import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { getJobs } from "@/lib/jobs-data";
import { cmsPageMetadata, renderCmsPage } from "@/lib/cms-pages-render";
import { getLegal } from "@/lib/legal-data";
import { getPortals } from "@/lib/cms-pages";
import { SITE_NAME, SITE_URL } from "@/lib/seo";
import { districts } from "@/lib/taxonomies";

/**
 * Chi siamo (piano N7/L1, 01/12/2026): chi c'è dietro il sito. Segnale di fiducia (E-E-A-T) che mancava:
 * Offerte Sanità è un portale di Quase (quase.pt), marchio di Truecode, Lda. Numeri calcolati dai dati del giorno.
 */
const DESCRIPTION = `${SITE_NAME} è uno degli otto portali di Quase: offerte di lavoro e concorsi nella sanità in Italia, raccolti ogni giorno dalle fonti ufficiali. Chi siamo, come lavoriamo e come contattarci.`;

const FALLBACK_METADATA: Metadata = {
  title: "Chi siamo",
  description: DESCRIPTION,
  alternates: { canonical: "/chi-siamo" },
  openGraph: {
    title: `Chi siamo | ${SITE_NAME}`,
    description: DESCRIPTION,
    url: "/chi-siamo",
    type: "website",
  },
};

export function generateMetadata(): Metadata {
  return cmsPageMetadata("chi-siamo", FALLBACK_METADATA);
}

// Numeri del giorno: la pagina si rigenera ogni ora (il prerender del build non ha i dati, vedi package-web-it.sh).
export const revalidate = 3600;

const nf = new Intl.NumberFormat("it-IT");

export default async function AboutPage() {
  const legal = getLegal();
  const LEGAL_OWNER = legal.owner;
  const PARENT_BRAND = legal.parentBrand;
  const QUASE_PORTALS = getPortals();
  const jobs = await getJobs();
  const sources = new Set(jobs.map((job) => job.source).filter(Boolean)).size;
  // Solo le 20 regioni (le offerte nazionali hanno «Italia» come luogo).
  const known = new Set<string>(districts);
  const regions = new Set(jobs.map((job) => job.district).filter((d): d is string => !!d && known.has(d))).size;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    name: `Chi siamo | ${SITE_NAME}`,
    url: `${SITE_URL}/chi-siamo`,
    inLanguage: "it-IT",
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
          <p className="section-kicker">Chi siamo</p>
          <h1>Un portale di Quase</h1>
          <p>
            {SITE_NAME} raccoglie ogni giorno le offerte di lavoro e i concorsi
            nella sanità in Italia: aziende sanitarie, ospedali, strutture
            private e accreditate, enti pubblici. Fa parte di{" "}
            <a href={PARENT_BRAND.url}>Quase</a>, un progetto che riunisce otto
            portali di lavoro nella sanità e nella scuola in Italia, Portogallo,
            Brasile e Spagna.
          </p>

          <h2>Oggi su {SITE_NAME}</h2>
          <ul>
            <li>
              <strong>{nf.format(jobs.length)}</strong>
              {" offerte e concorsi attivi"}
            </li>
            <li>
              <strong>{nf.format(sources)}</strong>
              {" fonti controllate"}
            </li>
            <li>
              <strong>{nf.format(regions)}</strong>
              {" regioni con almeno un’offerta"}
            </li>
          </ul>

          <h2>Cosa facciamo e cosa non facciamo</h2>
          <p>
            Cerchiamo gli annunci nelle fonti ufficiali, li rendiamo facili da
            confrontare (professione, regione, scadenza) e rimuoviamo quelli
            scaduti. Non scriviamo gli annunci, non selezioniamo candidati e non
            riceviamo curriculum: la candidatura si fa sempre sul sito
            dell&apos;ente o dell&apos;azienda, che resta il riferimento per
            requisiti e scadenze. I dettagli sono in{" "}
            <Link href="/come-funziona">Come funziona</Link> e in{" "}
            <Link href="/come-raccogliamo-le-offerte">Come raccogliamo le offerte</Link>.
          </p>

          <h2>Gli otto portali Quase</h2>
          <ul>
            {QUASE_PORTALS.map((portal) => (
              <li key={portal.url}>
                {portal.area}, {portal.country}:{" "}
                {portal.url === SITE_URL ? (
                  <strong>{portal.name}</strong>
                ) : (
                  <a href={portal.url}>{portal.name}</a>
                )}
              </li>
            ))}
          </ul>

          <h2>Chi c&apos;è dietro</h2>
          <p>
            Quase è un marchio di {LEGAL_OWNER.name} (codice fiscale portoghese{" "}
            {PARENT_BRAND.taxId}), con sede in {LEGAL_OWNER.address}.
          </p>
          <p>
            Per segnalare un errore in un annuncio o per qualsiasi domanda:{" "}
            <a href={`mailto:${LEGAL_OWNER.email}`}>{LEGAL_OWNER.email}</a>{" "}
            oppure la pagina <Link href="/contatti">Contatti</Link>. Le
            informazioni legali sono in{" "}
            <Link href="/note-legali">Note legali</Link> e{" "}
            <Link href="/privacy">Privacy</Link>.
          </p>
        </article>
      </main>
      <Footer />
    </>
  );
}
