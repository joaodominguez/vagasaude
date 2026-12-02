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
  formatEurRound,
  SALARY_YEAR,
  type Career,
  type PayRow,
} from "@/lib/salary-tables";
import { SITE_NAME, truncateMeta } from "@/lib/seo";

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

function RowCells({ row }: { row: PayRow }) {
  return (
    <>
      <td className="py-2.5 pr-3">
        <span className="font-semibold">{row.service}</span>
        <span className="block text-xs text-muted">
          {row.year}
          {row.note ? ` · ${row.note}` : ""}
        </span>
      </td>
      <td className="py-2.5 text-right font-semibold">{formatEurRound(row.annual / 12)}</td>
      <td className="py-2.5 text-right text-muted">{formatEurRound(row.annual)}</td>
      <td className="py-2.5 pl-3 text-xs">
        <a href={row.source.url} className="underline" rel="noopener" target="_blank">
          Fonte
        </a>
      </td>
    </>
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
            <section key={table.name} className="content-card overflow-x-auto p-5">
              <h2 className="text-lg font-extrabold">{table.name}</h2>
              <table className="mt-4 w-full min-w-[30rem] text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-muted">
                  <tr>
                    <th className="pb-2 font-extrabold">Contratto / ente</th>
                    <th className="pb-2 text-right font-extrabold">Lordo mensile (÷ 12)</th>
                    <th className="pb-2 text-right font-extrabold">Lordo annuo</th>
                    <th className="pb-2 pl-3 font-extrabold" />
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((row) => (
                    <tr key={`${row.service}-${row.year}-${row.annual}`} className={`border-t border-border align-top ${row.kind === "total" ? "bg-primary-soft/40 font-bold" : ""}`}>
                      <RowCells row={row} />
                    </tr>
                  ))}
                </tbody>
              </table>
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
            Fonti:{" "}
            {sources.map((source, index) => (
              <span key={source.url}>
                {index > 0 && "; "}
                <a href={source.url} className="underline" rel="noopener" target="_blank">
                  {source.label}
                </a>
              </span>
            ))}
            . Importi lordi, esclusi {career.excludes}.
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
