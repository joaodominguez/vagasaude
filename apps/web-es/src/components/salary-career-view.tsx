import Link from "@/components/site-link";
import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { NetSalarySimulator } from "@/components/net-salary-simulator";
import type { getPrivateSalaryData } from "@/lib/salary-observatory";
import {
  careerEntry,
  careerRange,
  formatDateES,
  formatEurRound,
  MAX_CONTRIBUTION_BASE,
  netSalary,
  SALARY_CHECKED_AT,
  SALARY_PUBLISHED_AT,
  SALARY_SOURCES,
  SALARY_YEAR,
  type Career,
  type PayRow,
  type SalarySource,
} from "@/lib/salary-tables";
import { SITE_NAME, SITE_URL, truncateMeta } from "@/lib/seo";

type SourceKey = keyof typeof SALARY_SOURCES;

function sourceOf(key: SourceKey): SalarySource {
  return SALARY_SOURCES[key];
}

/** «4 de diciembre de 2026» */
function longDateES(iso: string) {
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));
}

function sourceDate(source: SalarySource) {
  if (!source.date) return "";
  return source.dateKind === "vigor"
    ? ` (en vigor desde el ${formatDateES(source.date)})`
    : ` (publicado el ${formatDateES(source.date)})`;
}

/** Importes de las tablas: siempre con separador de miles (1.199,52), sin «€» (va en la leyenda), cifras tabulares. */
const NUM2 = new Intl.NumberFormat("es-ES", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: "always",
});
const NUM0 = new Intl.NumberFormat("es-ES", {
  maximumFractionDigits: 0,
  useGrouping: "always",
});
const amount = (value: number | null) =>
  value === null ? "—" : NUM2.format(value);
const amount0 = (value: number) => NUM0.format(value);

/** L5 (04/12): fuente(s) oficial(es) de la tabla, una por línea, con la fecha y la última verificación. */
function TableSources({ keys }: { keys: SourceKey[] }) {
  return (
    <details className="group mt-4 border-t border-border pt-3 text-xs leading-5 text-muted">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-1.5 gap-y-0.5 [&::-webkit-details-marker]:hidden">
        <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 text-primary">
          <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>
          {keys.length > 1 ? "Fuentes oficiales verificadas" : "Fuente oficial verificada"} el {formatDateES(SALARY_CHECKED_AT)}
        </span>
        <span aria-hidden="true" className="hidden sm:inline">·</span>
        <span className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-primary underline-offset-2 group-hover:underline">
          Ver {keys.length > 1 ? `fuentes (${keys.length})` : "fuente"}
          <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3 w-3 shrink-0 text-primary transition-transform group-open:rotate-90">
            <path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </summary>
      <ul className="mt-2 space-y-1 border-l-2 border-border pl-3">
        {keys.map((key) => {
          const source = sourceOf(key);
          return (
            <li key={key}>
              <a href={source.url} className="underline" rel="noopener" target="_blank">
                {source.label}
              </a>
              {sourceDate(source)}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

type PrivateData = Awaited<ReturnType<typeof getPrivateSalaryData>>;

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function netOf(annual: number) {
  return netSalary({
    annualGross: annual,
    payments: 14,
    household: "single",
    children: 0,
    childrenUnder3: 0,
    contract: "indefinido",
  });
}

export function buildCareerSalaryMetadata(career: Career): Metadata {
  const entry = careerEntry(career);
  const net = netOf(entry.annual).netMonthlyEquivalent;
  const title = `Sueldo de ${career.label} en ${SALARY_YEAR}: tablas oficiales y neto`;
  const description = truncateMeta(
    `Cuánto cobra un ${career.label} en España: desde ${formatEurRound(entry.monthlyEquivalent)} brutos al mes (unos ${formatEurRound(net)} netos) según las tablas oficiales de los servicios de salud. Tablas por servicio de salud, sueldos en ofertas privadas y simulador de neto.`,
    160,
  );
  const url = `/salarios/${career.slug}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: "website",
      siteName: SITE_NAME,
      locale: "es_ES",
    },
  };
}

const NUM_CELL = "whitespace-nowrap py-3 pl-5 text-right align-top";

function RowCells({ row }: { row: PayRow }) {
  const net = netOf(row.annual).netMonthlyEquivalent;
  return (
    <>
      <td className="sticky left-0 z-10 bg-surface shadow-[1px_0_0_var(--border)] sm:static sm:shadow-none w-[9.5rem] min-w-[9.5rem] py-3 pr-4 align-top sm:w-auto">
        <span className="font-semibold">{row.service}</span>
        <span className="mt-0.5 block text-xs leading-5 text-muted sm:max-w-[22rem]">
          {row.year}
          {/* En el móvil la nota va debajo de la tabla (lista «Servicio: nota»), para que la columna fija sea corta. */}
          {row.note ? <span className="hidden sm:inline">{` · ${row.note}`}</span> : null}
        </span>
      </td>
      <td className={NUM_CELL}>{amount(row.base)}</td>
      <td className={NUM_CELL}>{amount(row.destination)}</td>
      <td className={NUM_CELL}>{amount(row.specific)}</td>
      <td className={`${NUM_CELL} font-semibold`}>{amount(row.monthly)}</td>
      <td className={`${NUM_CELL} text-muted`}>{amount(row.extra)}</td>
      <td className={`${NUM_CELL} text-muted`}>
        {row.estimated ? "≈ " : ""}
        {amount0(row.annual)}
      </td>
      <td className={`${NUM_CELL} font-semibold text-primary`}>
        {amount0(net)}
      </td>
    </>
  );
}

export function SalaryCareerView({
  career,
  privateData,
  jobsHref,
}: {
  career: Career;
  privateData: PrivateData;
  jobsHref: string;
}) {
  const entry = careerEntry(career);
  const entryNet = netOf(entry.annual);
  const range = careerRange(career);
  const hasAds = !!privateData && privateData.recent.length > 0;
  const usedSources = [
    ...new Set(career.tables.flatMap((t) => t.rows.map((r) => r.source))),
  ] as Array<keyof typeof SALARY_SOURCES>;
  const footerSources = [...usedSources, "cotizacion", "irpf"] as SourceKey[];
  const pageUrl = `${SITE_URL}/salarios/${career.slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": pageUrl,
    url: pageUrl,
    name: `Sueldo de ${career.label} en ${SALARY_YEAR}`,
    inLanguage: "es-ES",
    datePublished: SALARY_PUBLISHED_AT,
    dateModified: SALARY_CHECKED_AT,
    isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL },
    citation: footerSources.map((key) => {
      const source = sourceOf(key);
      return {
        "@type": "CreativeWork",
        name: source.label,
        url: source.url,
        ...(source.date && source.dateKind !== "vigor"
          ? { datePublished: source.date }
          : {}),
      };
    }),
  };
  const faq = [
    {
      q: `¿Cuánto cobra un ${career.label} en el sistema público?`,
      a: `Según las tablas oficiales verificadas, el bruto anual equivale a entre ${formatEurRound(range.min)} y ${formatEurRound(range.max)} al mes (total anual entre 12, con las pagas extra prorrateadas), sin trienios, carrera profesional ni guardias. Varía de un servicio de salud a otro porque cada comunidad fija su complemento específico.`,
    },
    {
      q: `¿Cuál es el sueldo mínimo verificado de un ${career.label}?`,
      a: `La tabla con el importe más bajo que hemos verificado (${entry.row.service}, ${entry.row.year}) suma ${formatEurRound(entry.annual)} brutos al año, es decir ${formatEurRound(entry.monthlyEquivalent)} al mes en 12 pagas (unos ${formatEurRound(entryNet.netMonthlyEquivalent)} netos para soltero sin hijos con contrato indefinido). No es el mínimo de toda España: hay comunidades que no hemos podido verificar.`,
    },
    {
      q: "¿Las pagas extra están incluidas?",
      a: "En las tablas, el «total mensual» es la paga ordinaria (12 al año) y las dos pagas extra (junio y diciembre) se muestran aparte. El bruto anual suma las 14 pagas; el neto mensual equivalente es el neto anual dividido entre 12.",
    },
    ...(privateData
      ? [
          {
            q: `¿Y en el sector privado, cuánto se paga a un ${career.label}?`,
            a: `En las ${privateData.count} ofertas privadas con sueldo que hemos analizado en los últimos 6 meses, el valor mediano es ${formatEurRound(privateData.median)} brutos al mes (la mitad, entre ${formatEurRound(privateData.p25)} y ${formatEurRound(privateData.p75)}). Los importes anuales se dividen entre 12.`,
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
                { label: "Inicio", href: "/" },
                { label: "Salarios", href: "/salarios" },
                { label: capitalize(career.label) },
              ]}
            />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              Sueldo de {career.label} en {SALARY_YEAR}
            </h1>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
              {career.intro} La tabla pública verificada más baja equivale a{" "}
              <strong className="text-foreground">
                {formatEurRound(entry.monthlyEquivalent)} brutos
              </strong>{" "}
              al mes (unos{" "}
              <strong className="text-foreground">
                {formatEurRound(entryNet.netMonthlyEquivalent)} netos
              </strong>
              ).
            </p>
            <p className="mt-3 text-xs text-muted">
              Tablas oficiales de {SALARY_YEAR} · fuentes verificadas el{" "}
              <time dateTime={SALARY_CHECKED_AT}>
                {longDateES(SALARY_CHECKED_AT)}
              </time>
            </p>
          </div>
        </section>

        <div className="page-container space-y-6 py-10">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="content-card p-5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-muted">
                Mínimo verificado
              </p>
              <p className="mt-2 text-2xl font-extrabold">
                {formatEurRound(entry.monthlyEquivalent)}
              </p>
              <p className="mt-1 text-sm text-muted">
                bruto/mes (anual ÷ 12) ·{" "}
                {formatEurRound(entryNet.netMonthlyEquivalent)} neto
              </p>
            </div>
            <div className="content-card p-5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-muted">
                Tablas públicas
              </p>
              <p className="mt-2 text-2xl font-extrabold">
                {formatEurRound(range.min)} – {formatEurRound(range.max)}
              </p>
              <p className="mt-1 text-sm text-muted">
                bruto/mes (anual ÷ 12) · según servicio de salud
              </p>
            </div>
            <div className="content-card p-5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-muted">
                En ofertas privadas
              </p>
              <p className="mt-2 text-2xl font-extrabold">
                {privateData ? formatEurRound(privateData.median) : "—"}
              </p>
              <p className="mt-1 text-sm text-muted">
                {privateData
                  ? `mediana de ${privateData.count} ofertas`
                  : "pocas ofertas con sueldo"}
              </p>
            </div>
          </div>

          {hasAds && privateData && (
            <section className="content-card p-5">
              <h2 className="text-lg font-extrabold">
                Ofertas abiertas con sueldo
              </h2>
              <ul className="mt-3 divide-y divide-border">
                {privateData.recent.map((ad) => (
                  <li
                    key={ad.slug}
                    className="flex flex-wrap items-baseline justify-between gap-2 py-3"
                  >
                    <span className="min-w-0">
                      <Link
                        href={`/empleo/${ad.slug}`}
                        className="font-semibold hover:text-primary"
                      >
                        {ad.title}
                      </Link>
                      <span className="block text-sm text-muted">
                        {ad.company} · {ad.district}
                      </span>
                    </span>
                    <span className="text-sm font-bold text-primary">
                      {ad.salaryText}
                    </span>
                  </li>
                ))}
              </ul>
              <Link
                href={jobsHref}
                className="button button-secondary mt-4 inline-flex"
              >
                Ver todas las ofertas de {career.label}
              </Link>
            </section>
          )}

          {career.tables.map((table) => (
            <section key={table.name} className="content-card min-w-0 p-5">
              <h2 className="text-lg font-extrabold">{table.name}</h2>
              <p className="mt-1 text-xs text-muted sm:hidden">
                Desliza la tabla para ver todas las columnas →
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[52rem] text-left text-sm tabular-nums">
                  <thead className="text-[0.7rem] uppercase tracking-wider text-muted">
                    <tr className="border-b border-border">
                      <th className="sticky left-0 z-10 bg-surface shadow-[1px_0_0_var(--border)] sm:static sm:shadow-none w-[9.5rem] min-w-[9.5rem] pb-2 pr-4 align-bottom font-extrabold sm:w-auto">
                        Servicio de salud / convenio
                      </th>
                      <th className="whitespace-nowrap pb-2 pl-5 text-right align-bottom font-extrabold">
                        Sueldo base
                      </th>
                      <th className="whitespace-nowrap pb-2 pl-5 text-right align-bottom font-extrabold">
                        C. destino
                      </th>
                      <th className="whitespace-nowrap pb-2 pl-5 text-right align-bottom font-extrabold">
                        C. específico
                      </th>
                      <th className="whitespace-nowrap pb-2 pl-5 text-right align-bottom font-extrabold">
                        Mensual
                      </th>
                      <th className="whitespace-nowrap pb-2 pl-5 text-right align-bottom font-extrabold">
                        Paga extra
                      </th>
                      <th className="whitespace-nowrap pb-2 pl-5 text-right align-bottom font-extrabold">
                        Anual bruto
                      </th>
                      <th className="whitespace-nowrap pb-2 pl-5 text-right align-bottom font-extrabold">
                        Neto/mes
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.map((row) => (
                      <tr
                        key={`${row.service}-${row.year}-${row.monthly}`}
                        className="border-b border-border last:border-0"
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
                Importes en euros brutos. Mensual: paga ordinaria (12 al año).
                Anual bruto: 14 pagas
                {table.rows.some((row) => row.estimated)
                  ? " («≈» = estimado: la fuente solo da el mensual)"
                  : ""}
                . Neto/mes: neto anual entre 12, para soltero/a sin hijos con
                contrato indefinido. «C. específico» incluye productividad fija
                y otros complementos fijos.
              </p>
              <TableSources
                keys={[...new Set(table.rows.map((row) => row.source))]}
              />
            </section>
          ))}

          {!hasAds && (
            <Link
              href={jobsHref}
              className="button button-secondary inline-flex"
            >
              Ver ofertas de {career.label}
            </Link>
          )}

          <section className="content-card p-5">
            <h2 className="text-lg font-extrabold">
              Cómo calculamos el sueldo neto
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              Neto estimado = bruto anual (14 pagas) − cotización a la Seguridad
              Social − retención de IRPF, para un/a soltero/a sin hijos con
              contrato indefinido. La cotización del trabajador es del 6,50 %
              (contingencias comunes 4,70 %, MEI 0,15 %, formación profesional
              0,10 % y desempleo 1,55 %; 1,60 % con contrato temporal), con una
              base máxima de {amount(MAX_CONTRIBUTION_BASE)} € al mes, según la{" "}
              <a
                href={SALARY_SOURCES.cotizacion.url}
                className="underline"
                rel="noopener"
                target="_blank"
              >
                Orden PJC/297/2026
              </a>
              . La retención sigue el{" "}
              <a
                href={SALARY_SOURCES.irpf.url}
                className="underline"
                rel="noopener"
                target="_blank"
              >
                procedimiento general de la AEAT para 2026
              </a>{" "}
              (escala del art. 101.1 de la Ley del IRPF, reducción por
              rendimientos del trabajo, 2.000 € de otros gastos y mínimo
              personal de 5.550 €). El neto mensual equivalente es el neto anual
              entre 12. No incluye trienios, carrera profesional, guardias ni
              deducciones autonómicas: es una estimación de la retención, no la
              cuota final de la declaración de la renta.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-lg font-extrabold">
              Calcula tu sueldo neto
            </h2>
            <NetSalarySimulator initialAnnual={entry.annual} />
          </section>

          <section className="content-card p-5">
            <h2 className="text-lg font-extrabold">Preguntas frecuentes</h2>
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
            Importes brutos, sin trienios, carrera profesional, guardias ni turnicidad. «≈» indica un anual estimado (12 × mensual + 2 pagas extra de sueldo base y complemento de destino) cuando la fuente solo da el mensual. El neto es una estimación para soltero/a sin hijos con contrato indefinido. Las fuentes oficiales de cada tabla, con su fecha, están bajo la tabla; las del cálculo del
            neto, en «Cómo calculamos el sueldo neto».
          </p>
        </div>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
      </main>
      <Footer />
    </>
  );
}
