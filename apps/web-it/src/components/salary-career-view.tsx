import Link from "@/components/site-link";
import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import type { getPrivateSalaryData } from "@/lib/salary-observatory";
import {
  careerBase,
  careerEntry,
  careerRange,
  formatDateIT,
  formatEurRound,
  SALARY_CHECKED_AT,
  SALARY_PUBLISHED_AT,
  SALARY_YEAR,
  type Career,
  type PayRow,
  type SalarySource,
} from "@/lib/salary-tables";
import { SITE_NAME, SITE_URL, truncateMeta } from "@/lib/seo";

export type CareerLinks = {
  concorsiCount: number;
  soonCount: number;
  concorsiHref: string | null;
  hubHref: string | null;
  hubLabel: string | null;
  expiringHref: string | null;
};

/** Confronto con la Germania: solo la tabella TVöD-P 2026 (Pflege, enti pubblici comunali), fonte ufficiale citata. */
const GERMANY_NOTE = {
  text: "In Germania il personale infermieristico degli enti pubblici comunali è inquadrato nel contratto TVöD-P: nella tabella 2026 il gruppo di inquadramento P 7 prevede, dal livello (Stufe) 2 al 6, da 3.510,30 a 4.305,40 € lordi al mese a tempo pieno; l'inquadramento effettivo dipende dal profilo e dal datore di lavoro. Sono importi lordi mensili di un altro Paese e di un altro sistema: non si confrontano direttamente con il tabellare italiano, perché cambiano imposte, contributi, tredicesima e costo della vita. Per lavorare in Germania occorre inoltre il riconoscimento del titolo e la conoscenza della lingua.",
  source: {
    label: "Entgelttabelle TVöD-P 2026, Città di Stoccarda (tabella contrattuale per Pflege, Betreuung)",
    url: "https://www.stuttgart.de/medien/ibs/entgelttabelle_tvoed-p_2026.pdf",
  },
};

type PrivateData = Awaited<ReturnType<typeof getPrivateSalaryData>>;

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function buildCareerSalaryMetadata(career: Career): Metadata {
  const entry = careerEntry(career);
  const title = `Stipendio ${career.label} nel ${SALARY_YEAR}: tabelle ufficiali`;
  const description = truncateMeta(
    `Quanto guadagna ${career.indefinite} in Italia: a partire da ${formatEurRound(entry.monthlyEquivalent)} lordi al mese secondo le tabelle retributive pubbliche, con fonti e retribuzioni indicate negli annunci del settore privato.`,
    160,
  );
  const url = `/stipendi/${career.slug}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "website", siteName: SITE_NAME, locale: "it_IT" },
  };
}

/** Importi delle tabelle: separatore delle migliaia sempre (26.995,51), senza «€» (è nella legenda), cifre tabulari. */
const NUM2 = new Intl.NumberFormat("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
const TD_NUM = "whitespace-nowrap py-3 pl-4 text-right align-top";

/** «4 dicembre 2026» */
function longDateIT(iso: string) {
  return new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );
}

function sourceDate(source: SalarySource) {
  if (!source.date) return "";
  // L'etichetta può già contenere la data («sottoscritto il 27/02/2026», «dell'11/3/2024»): non ripeterla.
  const [y, m, d] = source.date.split("-");
  const plain = `${Number(d)}/${Number(m)}/${y}`;
  if (source.label.includes(formatDateIT(source.date)) || source.label.includes(plain)) return "";
  return source.dateKind === "pubblicazione"
    ? ` (pubblicata il ${formatDateIT(source.date)})`
    : ` (sottoscritto il ${formatDateIT(source.date)})`;
}

function RowCells({ row }: { row: PayRow }) {
  return (
    <>
      <td className="py-3 pr-4 align-top">
        <span className="font-semibold">{row.service}</span>
        <span className="mt-0.5 block text-xs leading-5 text-muted">
          {row.year}
          {/* Sul telefono la nota va sotto la tabella (elenco «voce: nota»), così la riga resta corta. */}
          {row.note ? <span className="hidden sm:inline">{` · ${row.note}`}</span> : null}
        </span>
      </td>
      <td className={`${TD_NUM} font-semibold`}>{NUM2.format(row.annual / 12)}</td>
      <td className={`${TD_NUM} text-muted`}>{NUM2.format(row.annual)}</td>
    </>
  );
}

/** L5 (04/12): fonti ufficiali della tabella in un blocco chiuso, con data e ultima verifica. */
function TableSources({ sources }: { sources: SalarySource[] }) {
  if (!sources.length) return null;
  return (
    <details className="group mt-4 border-t border-border pt-3 text-xs leading-5 text-muted">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-1.5 gap-y-0.5 [&::-webkit-details-marker]:hidden">
        <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 text-primary">
          <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>
          {sources.length > 1 ? "Fonti ufficiali verificate" : "Fonte ufficiale verificata"} il {formatDateIT(SALARY_CHECKED_AT)}
        </span>
        <span aria-hidden="true" className="hidden sm:inline">·</span>
        <span className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-primary underline-offset-2 group-hover:underline">
          Vedi {sources.length > 1 ? `fonti (${sources.length})` : "fonte"}
          <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3 w-3 shrink-0 text-primary transition-transform group-open:rotate-90">
            <path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </summary>
      <ul className="mt-2 space-y-1 border-l-2 border-border pl-3">
        {sources.map((source) => (
          <li key={source.url}>
            <a href={source.url} className="underline" rel="noopener" target="_blank">
              {source.label}
            </a>
            {sourceDate(source)}
          </li>
        ))}
      </ul>
    </details>
  );
}

export function SalaryCareerView({
  career,
  privateData,
  jobsHref,
  links,
}: {
  career: Career;
  privateData: PrivateData;
  jobsHref: string;
  links?: CareerLinks;
}) {
  const entry = careerEntry(career);
  const range = careerRange(career);
  const base = careerBase(career);
  const hasAds = !!privateData && privateData.recent.length > 0;
  const sources = [
    ...new Map(
      career.tables.flatMap((t) => t.rows.map((r) => [r.source.url, r.source] as const)),
    ).values(),
  ];
  const pageUrl = `${SITE_URL}/stipendi/${career.slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": pageUrl,
    url: pageUrl,
    name: `Stipendio ${career.label} nel ${SALARY_YEAR}`,
    inLanguage: "it-IT",
    datePublished: SALARY_PUBLISHED_AT,
    dateModified: SALARY_CHECKED_AT,
    isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL },
    citation: sources.map((source) => ({
      "@type": "CreativeWork",
      name: source.label,
      url: source.url,
      ...(source.date ? { datePublished: source.date } : {}),
    })),
  };

  const faq = [
    {
      q: `Quanto guadagna ${career.indefinite} nel settore pubblico?`,
      a: `Secondo le tabelle ufficiali verificate (${career.ssn.contract}), il lordo annuo equivale a ${range.min === range.max ? formatEurRound(range.min) : `un valore compreso tra ${formatEurRound(range.min)} (solo stipendio tabellare) e ${formatEurRound(range.max)} (tabellare più componenti fisse a inizio carriera)`} al mese (totale annuo, tredicesima inclusa, diviso 12), esclusi ${career.excludes}.`,
    },
    {
      q: `Da quale retribuzione parte ${career.indefinite} nel SSN?`,
      a: `Il punto di partenza verificato (${entry.row.service}, ${entry.row.year}) è ${formatEurRound(entry.annual)} lordi l'anno, cioè ${formatEurRound(entry.monthlyEquivalent)} al mese. È un riferimento del contratto pubblico, non una media né la retribuzione di una specifica offerta: nel privato e nell'accreditato si applicano altri contratti.`,
    },
    ...(privateData
      ? [
          {
            q: `E nel settore privato, quanto guadagna ${career.indefinite}?`,
            a: `Negli ${privateData.count} annunci privati con retribuzione analizzati negli ultimi 6 mesi, il valore mediano è ${formatEurRound(privateData.median)} lordi al mese (la metà tra ${formatEurRound(privateData.p25)} e ${formatEurRound(privateData.p75)}). Gli importi annui sono divisi per 12.`,
          },
        ]
      : []),
  ];

  return (
    <>
      <Header />
      <main className="min-h-[70vh]">
        <section className="border-b border-border bg-surface py-8">
          <div className="page-container">
            <Breadcrumbs
              items={[
                { label: "Home", href: "/" },
                { label: "Stipendi", href: "/stipendi" },
                { label: capitalize(career.label) },
              ]}
            />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              Stipendio {career.label} nel {SALARY_YEAR}
            </h1>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
              {career.intro} Il riferimento pubblico verificato di partenza equivale a{" "}
              <strong className="text-foreground">{formatEurRound(entry.monthlyEquivalent)} lordi</strong> al mese.
            </p>
            <p className="mt-3 text-xs text-muted">
              Tabelle ufficiali {SALARY_YEAR} · fonti verificate il{" "}
              <time dateTime={SALARY_CHECKED_AT}>{longDateIT(SALARY_CHECKED_AT)}</time>
            </p>
          </div>
        </section>

        <div className="page-container space-y-6 py-10">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="content-card p-5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-muted">Riferimento SSN di partenza</p>
              <p className="mt-2 text-2xl font-extrabold">{formatEurRound(entry.monthlyEquivalent)}</p>
              <p className="mt-1 text-sm text-muted">lordi/mese (annuo ÷ 12)</p>
            </div>
            <div className="content-card p-5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-muted">
                {base ? "Solo stipendio tabellare" : "Contratto"}
              </p>
              <p className="mt-2 text-2xl font-extrabold">
                {base ? formatEurRound(base.annual / 12) : career.ssn.contract.replace("CCNL ", "")}
              </p>
              <p className="mt-1 text-sm text-muted">
                {base ? "lordi/mese (annuo ÷ 12)" : "CCNL, tabella ufficiale ARAN"}
              </p>
            </div>
            <div className="content-card p-5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-muted">Negli annunci privati</p>
              <p className="mt-2 text-2xl font-extrabold">
                {privateData ? formatEurRound(privateData.median) : "—"}
              </p>
              <p className="mt-1 text-sm text-muted">
                {privateData ? `mediana di ${privateData.count} annunci` : "pochi annunci con retribuzione"}
              </p>
            </div>
          </div>

          {hasAds && privateData && (
            <section className="content-card p-5">
              <h2 className="text-lg font-extrabold">Offerte aperte con retribuzione</h2>
              <ul className="mt-3 divide-y divide-border">
                {privateData.recent.map((ad) => (
                  <li key={ad.slug} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                    <span className="min-w-0">
                      <Link href={`/offerte/${ad.slug}`} className="font-semibold hover:text-primary">
                        {ad.title}
                      </Link>
                      <span className="block text-sm text-muted">
                        {ad.company} · {ad.district}
                      </span>
                    </span>
                    <span className="text-sm font-bold text-primary">{ad.salaryText}</span>
                  </li>
                ))}
              </ul>
              <Link href={jobsHref} className="button button-secondary mt-4 inline-flex">
                Vedi tutte le offerte per {career.label}
              </Link>
            </section>
          )}

          {career.tables.map((table) => (
            <section key={table.name} className="content-card min-w-0 p-5">
              <h2 className="text-lg font-extrabold">{table.name}</h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[17rem] text-left text-sm tabular-nums">
                  <thead className="text-[0.7rem] uppercase tracking-wider text-muted">
                    <tr className="border-b border-border">
                      <th className="pb-2 pr-4 align-bottom font-extrabold">Contratto / voce</th>
                      <th className="whitespace-nowrap pb-2 pl-4 text-right align-bottom font-extrabold">Lordo/mese</th>
                      <th className="whitespace-nowrap pb-2 pl-4 text-right align-bottom font-extrabold">Lordo annuo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.map((row) => (
                      <tr
                        key={`${row.service}-${row.year}-${row.annual}`}
                        className={`border-b border-border last:border-0 ${row.kind === "total" ? "bg-primary-soft/40 font-bold" : ""}`}
                      >
                        <RowCells row={row} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {table.rows.some((row) => row.note) && (
                <ul className="mt-3 space-y-1 text-xs leading-5 text-muted sm:hidden">
                  {table.rows
                    .filter((row) => row.note)
                    .map((row) => (
                      <li key={`${row.service}-${row.year}-nota`}>
                        <span className="font-semibold text-foreground">{row.service}:</span> {row.note}
                      </li>
                    ))}
                </ul>
              )}
              <p className="mt-3 text-xs leading-5 text-muted">
                Importi lordi in euro. Lordo annuo: totale dell&apos;anno secondo il CCNL (tredicesima inclusa dove
                prevista); lordo/mese: annuo ÷ 12. Esclusi {career.excludes}.
              </p>
              <TableSources sources={[...new Map(table.rows.map((row) => [row.source.url, row.source] as const)).values()]} />
            </section>
          ))}

          {!hasAds && (
            <Link href={jobsHref} className="button button-secondary inline-flex">
              Vedi le offerte per {career.label}
            </Link>
          )}

          {links && (
            <section className="content-card p-5">
              <h2 className="text-lg font-extrabold">Offerte e concorsi aperti per {career.label}</h2>
              <p className="mt-2 text-sm leading-6 text-muted">
                {links.concorsiCount > 0
                  ? `Su Offerte Sanità ci sono ora ${links.concorsiCount} ${links.concorsiCount === 1 ? "bando pubblico aperto" : "bandi pubblici aperti"} per questa professione${links.soonCount > 0 ? `, ${links.soonCount} in scadenza entro 14 giorni` : ""}: il contratto qui sopra è quello applicato da questi enti, salvo quanto indicato nel singolo bando.`
                  : "Al momento non ci sono bandi pubblici aperti per questa professione, ma puoi vedere le offerte di strutture pubbliche e private."}
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link href={jobsHref} className="button button-secondary inline-flex">
                  Offerte di lavoro per {career.label}
                </Link>
                {links.hubHref && links.hubLabel && (
                  <Link href={links.hubHref} className="button button-primary inline-flex">
                    {links.hubLabel}
                  </Link>
                )}
                {links.concorsiHref && (
                  <Link href={links.concorsiHref} className="button button-secondary inline-flex">
                    Tutti i concorsi
                  </Link>
                )}
                {links.expiringHref && (
                  <Link href={links.expiringHref} className="button button-secondary inline-flex">
                    Concorsi in scadenza
                  </Link>
                )}
              </div>
            </section>
          )}

          {career.slug === "infermiere" && (
            <section className="content-card p-5">
              <h2 className="text-lg font-extrabold">Lavorare in Germania: un riferimento contrattuale</h2>
              <p className="mt-2 text-sm leading-6 text-muted">{GERMANY_NOTE.text}</p>
              <p className="mt-2 text-xs text-muted">
                Fonte:{" "}
                <a href={GERMANY_NOTE.source.url} className="underline" rel="noopener" target="_blank">
                  {GERMANY_NOTE.source.label}
                </a>
                . Non pubblichiamo un confronto con la Svizzera perché non abbiamo una tabella ufficiale aggiornata e verificabile.
              </p>
            </section>
          )}

          <section className="content-card p-5">
            <h2 className="text-lg font-extrabold">Lordo e netto: come leggere gli importi</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              Tutti gli importi sono lordi e vengono dalle tabelle del contratto collettivo citate sotto ogni tabella:
              lo stipendio tabellare e le componenti fisse previste dal CCNL, senza anzianità, indennità variabili,
              turni, guardie o straordinari. Il lordo mensile è il totale annuo diviso per 12. Non calcoliamo il
              netto: dipende dai contributi previdenziali a carico del dipendente, dall&apos;IRPEF con le addizionali
              regionale e comunale (diverse da un comune all&apos;altro) e dalle detrazioni personali, e non abbiamo
              ancora un simulatore validato per l&apos;Italia. Per il netto esatto fa fede il cedolino.
            </p>
          </section>

          <section className="content-card p-5">
            <h2 className="text-lg font-extrabold">Domande frequenti</h2>
            <div className="mt-4 space-y-5">
              {faq.map((item) => (
                <div key={item.q}>
                  <h3 className="font-bold">{item.q}</h3>
                  <p className="mt-1 text-sm leading-6 text-muted">{item.a}</p>
                </div>
              ))}
            </div>
          </section>

          <p className="text-xs leading-5 text-muted">
            Importi lordi, esclusi {career.excludes}. Le fonti ufficiali di ogni tabella, con la data, sono sotto la
            tabella stessa.
          </p>
        </div>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
        />
      </main>
      <Footer />
    </>
  );
}
