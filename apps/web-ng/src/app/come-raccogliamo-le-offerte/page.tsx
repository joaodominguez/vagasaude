import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { getJobs } from "@/lib/jobs-data";
import { cmsPageMetadata, renderCmsPage } from "@/lib/cms-pages-render";
import { getLegal } from "@/lib/legal-data";
import { sourceGroups, type SourceGroup } from "@/lib/methodology";
import { SITE_NAME, SITE_URL } from "@/lib/seo";
import { JOB_SOURCES } from "@/lib/sources";

/**
 * L2 (03/12): «Come raccogliamo le offerte» — metodologia (fonti reali di oggi, frequenza, cosa facciamo, correzioni).
 * Segnale di affidabilità per Google dopo il core update di novembre. Testo dal CMS (con {{sources_list}} fornito qui);
 * senza la pagina nel CMS vale il JSX qui sotto con lo stesso contenuto.
 */
const PATH = "/come-raccogliamo-le-offerte";
const DESCRIPTION = `Da dove vengono le offerte di ${SITE_NAME}: le fonti ufficiali e private che controlliamo ogni giorno, ogni quanto le aggiorniamo e come togliamo gli annunci scaduti o ripetuti.`;

const FALLBACK_METADATA: Metadata = {
  title: "Come raccogliamo le offerte",
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: { title: `Come raccogliamo le offerte | ${SITE_NAME}`, description: DESCRIPTION, url: PATH, type: "website" },
};

export function generateMetadata(): Metadata {
  return cmsPageMetadata("come-raccogliamo-le-offerte", FALLBACK_METADATA);
}

// Numeri del giorno: la pagina si rigenera ogni ora (come /chi-siamo).
export const revalidate = 3600;

const nf = new Intl.NumberFormat("it-IT");

function SourcesList({ groups }: { groups: SourceGroup[] }) {
  return (
    <>
      {groups.map((group) => (
        <section key={group.kind}>
          <h3>
            {group.label} ({nf.format(group.total)} offerte)
          </h3>
          <ul>
            {group.items.map((item) => (
              <li key={item.id}>
                <a href={item.url} rel="nofollow">
                  {item.name}
                </a>
                : {nf.format(item.count)}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

export default async function MethodologyPage() {
  const legal = getLegal();
  const jobs = await getJobs();
  const groups = sourceGroups(jobs, JOB_SOURCES);
  const activeSources = groups.reduce((sum, g) => sum + g.items.length, 0);
  const list = <SourcesList groups={groups} />;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: `Come raccogliamo le offerte | ${SITE_NAME}`,
    url: `${SITE_URL}${PATH}`,
    inLanguage: "it-IT",
    description: DESCRIPTION,
    about: { "@id": `${SITE_URL}/#organization` },
    publisher: { "@type": "Organization", name: legal.parentBrand.name, url: legal.parentBrand.url },
  };

  const cms = await renderCmsPage("come-raccogliamo-le-offerte", { jsonLd, components: { sources_list: list } });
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
          <p className="section-kicker">Metodologia</p>
          <h1>Come raccogliamo le offerte</h1>
          <p>
            {SITE_NAME} non pubblica annunci propri: raccoglie le offerte di lavoro e i concorsi della sanità che enti
            pubblici, ospedali e strutture private pubblicano sui loro siti, e le mette in un unico posto, con filtri per
            professione e regione. Oggi sono <strong>{nf.format(jobs.length)}</strong> offerte attive da{" "}
            <strong>{nf.format(activeSources)}</strong> fonti.
          </p>

          <h2>Da dove vengono le offerte</h2>
          <p>Le fonti con almeno un&apos;offerta attiva oggi, con il numero di offerte di ciascuna:</p>
          {list}

          <h2>Ogni quanto aggiorniamo</h2>
          <p>
            Controlliamo tutte le fonti quattro volte al giorno, ogni sei ore. Le offerte nuove entrano subito negli
            elenchi e negli avvisi email; quelle che la fonte ritira o che superano la scadenza escono dagli elenchi.
          </p>

          <h2>Cosa facciamo con gli annunci</h2>
          <ul>
            <li>
              <strong>Un annuncio, una scheda:</strong> se la stessa offerta compare più volte, mostriamo una sola
              scheda.
            </li>
            <li>
              <strong>Scadenze:</strong> quando la scadenza passa, l&apos;offerta esce dagli elenchi. I concorsi
              pubblici scaduti restano consultabili per un periodo, con l&apos;avviso «bando scaduto».
            </li>
            <li>
              <strong>Solo ciò che serve:</strong> non proponiamo ai motori di ricerca le pagine con pochissime offerte
              né gli annunci ripetuti, per non duplicare contenuti già presenti altrove.
            </li>
            <li>
              <strong>Riassunto e stipendi:</strong> il riassunto «In sintesi» e i riferimenti retributivi SSN sono
              calcolati dai dati dell&apos;annuncio e dalle tabelle ufficiali; non sono la retribuzione dell&apos;offerta.
            </li>
          </ul>

          <h2>Non siamo il datore di lavoro</h2>
          <p>
            Non selezioniamo candidati e non riceviamo curriculum. La candidatura si fa sempre sul sito dell&apos;ente o
            dell&apos;azienda, che resta il riferimento per requisiti e scadenze. Più dettagli in{" "}
            <Link href="/come-funziona">Come funziona</Link> e in <Link href="/chi-siamo">Chi siamo</Link>.
          </p>

          <h2>Correzioni e rimozioni</h2>
          <p>
            Hai visto un errore in un annuncio, o sei l&apos;ente che l&apos;ha pubblicato e vuoi che lo togliamo? Scrivi
            a <a href={`mailto:${legal.owner.email}`}>{legal.owner.email}</a> indicando il link della scheda.
          </p>
          <p className="text-sm text-muted">Ultimo aggiornamento: 3 dicembre 2026.</p>
        </article>
      </main>
      <Footer />
    </>
  );
}
