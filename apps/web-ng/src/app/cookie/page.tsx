import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Footer } from "@/components/footer";
import { CookieSettingsButton } from "@/components/cookie-settings-button";
import { Header } from "@/components/header";
import { cmsPageMetadata, renderCmsPage } from "@/lib/cms-pages-render";
import { getLegal } from "@/lib/legal-data";
import { SITE_NAME } from "@/lib/seo";

const DESCRIPTION = `Cookie policy di ${SITE_NAME}: quali cookie e archiviazione locale usiamo, a cosa servono, quanto durano e come accettare o rifiutare gli analytics.`;

const FALLBACK_METADATA: Metadata = {
  title: "Cookie policy",
  description: DESCRIPTION,
  alternates: { canonical: "/cookie" },
  openGraph: {
    title: `Cookie policy | ${SITE_NAME}`,
    description: DESCRIPTION,
    url: "/cookie",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export function generateMetadata(): Metadata {
  return cmsPageMetadata("cookie", FALLBACK_METADATA);
}

export default async function CookiesPage() {
  const cms = await renderCmsPage("cookie");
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
          <p className="section-kicker">Trasparenza</p>
          <h1>Cookie policy</h1>
          <p>Ultimo aggiornamento: {LEGAL_LAST_UPDATED}.</p>

          <h2>1. Cosa sono i cookie</h2>
          <p>
            I cookie sono piccoli file che un sito salva sul tuo dispositivo.
            Questa policy riguarda anche tecnologie analoghe, come la memoria
            locale del browser (localStorage). Installiamo
            cookie di analisi solo se li accetti (consenso preventivo, opt-in)
            e puoi cambiare scelta in qualsiasi momento da «Impostazioni
            cookie» nel piè di pagina. Non usiamo cookie pubblicitari.
          </p>

          <h2>2. Titolare</h2>
          <p>
            {LEGAL_OWNER.name} (NIF {LEGAL_OWNER.taxId}), marchio {SITE_NAME}, di Quase (quase.pt),
            contatto{" "}
            <a href={`mailto:${LEGAL_OWNER.email}`}>{LEGAL_OWNER.email}</a>.
            Vedi le <Link href="/note-legali">note legali</Link> e
            l&apos;<Link href="/privacy">informativa sulla privacy</Link>.
          </p>

          <h2>3. Cookie tecnici necessari</h2>
          <p>
            Indispensabili al funzionamento del Sito o a ricordare le tue
            preferenze. Non sono usati per pubblicità né per analisi
            statistica.
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Tipo</th>
                  <th>Finalità</th>
                  <th>Durata</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>os_consent</td>
                  <td>Cookie di prima parte</td>
                  <td>
                    Salva la tua scelta sui cookie (accetta o rifiuta, versione e
                    data) per non ripetere la richiesta.
                  </td>
                  <td>13 mesi (395 giorni)</td>
                </tr>
                <tr>
                  <td>offertesanita-theme</td>
                  <td>localStorage di prima parte</td>
                  <td>Ricorda il tema chiaro/scuro scelto.</td>
                  <td>Fino alla cancellazione</td>
                </tr>
                <tr>
                  <td>Preferiti</td>
                  <td>localStorage di prima parte</td>
                  <td>
                    Salva nel tuo browser le offerte che contrassegni come
                    preferite. Non vengono inviate ai nostri server.
                  </td>
                  <td>Fino alla cancellazione</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            L&apos;area di amministrazione (riservata al titolare) usa
            l&apos;autenticazione HTTP di base del browser e non installa cookie
            di sessione per i visitatori.
          </p>
          <p>
            Misuriamo inoltre l&apos;uso del Sito con un contatore proprio,
            anonimo e aggregato (solo conteggi per giorno), che non usa cookie,
            non memorizza nulla sul tuo dispositivo e non conserva dati
            personali, quindi non richiede consenso.
          </p>

          <h2>4. Cookie di analisi (solo con il tuo consenso)</h2>
          <p>
            Ci permettono di misurare l&apos;uso del Sito e di migliorarlo.
            Vengono installati solo se premi «Accetta» nel banner dei cookie.
            Se premi «Rifiuta» (o non scegli), Google Analytics non installa
            alcun cookie sul tuo dispositivo. Non usiamo cookie pubblicitari.
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Fornitore</th>
                  <th>Finalità</th>
                  <th>Durata</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>_ga</td>
                  <td>Google Analytics 4 (Google Ireland Ltd.)</td>
                  <td>
                    Distingue gli utenti in forma pseudonima per le statistiche.
                  </td>
                  <td>2 anni</td>
                </tr>
                <tr>
                  <td>_ga_&lt;ID&gt;</td>
                  <td>Google Analytics 4</td>
                  <td>Mantiene lo stato della sessione.</td>
                  <td>2 anni</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            Le durate sono quelle dichiarate dal fornitore e possono cambiare.
            Non esiste alcun cookie pubblicitario né di personalizzazione degli
            annunci: ad_storage, ad_user_data e ad_personalization restano
            sempre negati.
          </p>
          <p>
            <strong>Google Consent Mode v2.</strong> Il Sito dichiara tutti i
            permessi negati per impostazione predefinita (analytics_storage,
            ad_storage, ad_user_data e ad_personalization), ma non carica
            alcuno script di Google prima che tu accetti (né se rifiuti): il
            tuo browser non contatta Google e Google non riceve il tuo
            indirizzo IP né altri dati tecnici. Solo premendo «Accetta» viene
            caricato Google Tag Manager, concesso analytics_storage e
            installati i cookie della tabella. Se revochi il consenso, torna
            negato e il tag non viene caricato nelle pagine successive.
          </p>

          <h2>5. Terze parti e trasferimenti extra-UE</h2>
          <p>
            Google Ireland Ltd. e Google LLC (Google Analytics e Google Tag
            Manager) possono trattare dati negli Stati Uniti o in altri Paesi
            fuori dallo Spazio economico europeo. Tali trasferimenti si basano
            sulla decisione di adeguatezza del EU-U.S. Data Privacy Framework
            (se il fornitore è certificato) e/o sulle clausole contrattuali
            tipo della Commissione europea. Per i dati di analisi avvengono
            solo se accetti i cookie di analisi. Maggiori informazioni
            nell&apos;informativa di{" "}
            <a
              href="https://policies.google.com/privacy?hl=it"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google
            </a>
            . Altri soggetti che trattano dati tecnici (Cloudflare come CDN e
            Hetzner come hosting) sono descritti nell&apos;
            <Link href="/privacy">informativa sulla privacy</Link>; non
            installano cookie di tracciamento sul tuo dispositivo.
          </p>

          <h2>6. Come accettare, rifiutare o revocare il consenso</h2>
          <p>
            Puoi cambiare idea in qualsiasi momento:{" "}
            <CookieSettingsButton className="link-button" /> (anche nel piè di
            pagina di ogni pagina). Se rifiuti o revochi il consenso,
            smettiamo di inviare eventi a Google Analytics ed eliminiamo i suoi
            cookie; la tua scelta viene conservata per 13 mesi, poi te la
            chiederemo di nuovo.
          </p>
          <p>
            Puoi inoltre bloccare o eliminare i cookie dalle impostazioni del
            tuo browser (Chrome, Firefox, Safari, Edge), tenendo presente che
            alcune funzioni del Sito potrebbero non funzionare.
          </p>

          <h2>7. Maggiori informazioni</h2>
          <p>
            Linee guida del Garante sui cookie e altri strumenti di tracciamento:{" "}
            <a
              href="https://www.garanteprivacy.it"
              target="_blank"
              rel="noopener noreferrer"
            >
              garanteprivacy.it
            </a>
            . In caso di dubbi scrivici a{" "}
            <a href={`mailto:${LEGAL_OWNER.email}`}>{LEGAL_OWNER.email}</a>.
          </p>
        </article>
      </main>
      <Footer />
    </>
  );
}
