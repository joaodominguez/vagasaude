import Link from "@/components/site-link";
import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import type { getPrivateSalaryData } from "@/lib/salary-observatory";
import {
  careerEntry,
  careerRange,
  formatDateES,
  formatMxn,
  formatMxnRound,
  SALARY_CHECKED_AT,
  SALARY_PUBLISHED_AT,
  SALARY_SOURCES,
  SALARY_YEAR,
  type Career,
  type SalarySource,
} from "@/lib/salary-tables";
import { SITE_NAME, SITE_URL, truncateMeta } from "@/lib/seo";

type PrivateData = Awaited<ReturnType<typeof getPrivateSalaryData>>;

function sourceDate(source: SalarySource) {
  return source.date ? ` (publicado el ${formatDateES(source.date)})` : "";
}

export function buildCareerSalaryMetadata(career: Career): Metadata {
  const entry = careerEntry(career);
  const title = `Sueldo de ${career.label} en el IMSS en ${SALARY_YEAR}: tabulador en MXN`;
  const description = truncateMeta(
    `Cuánto gana un ${career.label} en el IMSS: desde ${formatMxnRound(entry.monthlyEquivalent)} al mes de sueldo tabular, sin prestaciones, según el tabulador vigente desde el 16/10/2026, con fuentes y fechas.`,
    160,
  );
  const url = `/salarios/${career.slug}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "website", siteName: SITE_NAME, locale: "es_MX" },
  };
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
  const range = careerRange(career);
  const heading = `Sueldo de ${career.label} en el IMSS en ${SALARY_YEAR}`;
  const faq = [
    {
      q: `¿Cuánto gana un ${career.label} en el IMSS?`,
      a: `El sueldo tabular mensual va de ${formatMxnRound(range.min)} a ${formatMxnRound(range.max)} según la categoría, desde el 16/10/2026. Es el sueldo base de jornada de 8 horas, sin prestaciones.`,
    },
    {
      q: "¿Incluye prestaciones?",
      a: "No. Son sueldos tabulares. La compensación total con las prestaciones del contrato colectivo es mayor, pero no tenemos una fuente verificada para publicar una cifra.",
    },
    {
      q: "¿Qué significa «estimación»?",
      a: "Es nuestro cálculo (tabulador anterior × 1,029). Las fuentes publican el aumento del 2,9 % pero no el importe de esa categoría. Lo sustituiremos cuando haya fuente oficial.",
    },
  ];
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: heading,
    url: `${SITE_URL}/salarios/${career.slug}`,
    inLanguage: "es-MX",
    datePublished: SALARY_PUBLISHED_AT,
    dateModified: SALARY_CHECKED_AT,
    isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL },
  };
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
  return (
    <>
      <Header />
      <main className="min-h-[70vh]">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
        <section className="border-b border-border bg-surface py-8">
          <div className="page-container">
            <Breadcrumbs
              items={[
                { label: "Inicio", href: "/" },
                { label: "Salarios", href: "/salarios" },
                { label: career.careerName },
              ]}
            />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">{heading}</h1>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">{career.intro}</p>
            <p className="mt-3">
              <Link href={jobsHref} className="font-semibold text-primary hover:underline">
                Ver vacantes de {career.profession.toLowerCase()} →
              </Link>
            </p>
          </div>
        </section>

        <div className="page-container space-y-6 py-10">
          {career.tables.map((table) => (
            <section key={table.name} className="content-card overflow-x-auto p-5">
              <h2 className="text-lg font-extrabold">{table.name}</h2>
              <table className="mt-4 w-full min-w-[30rem] text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-muted">
                  <tr>
                    <th className="pb-2 font-extrabold">Categoría</th>
                    <th className="pb-2 pl-3 text-right font-extrabold">Hasta 15/10/2026</th>
                    <th className="pb-2 pl-3 text-right font-extrabold">Desde 16/10/2026</th>
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((r) => (
                    <tr key={r.service} className="border-t border-border">
                      <td className="py-3 pr-3 align-top">
                        <span className="font-semibold">{r.service}</span>
                        {r.note && <span className="mt-0.5 block text-xs text-muted">{r.note}</span>}
                      </td>
                      <td className="whitespace-nowrap py-3 pl-3 text-right align-top tabular-nums">{formatMxn(r.previous)}</td>
                      <td className="whitespace-nowrap py-3 pl-3 text-right align-top font-semibold tabular-nums">
                        {r.currentEstimated ? "≈ " : ""}
                        {formatMxn(r.current)}
                        {r.currentEstimated && <span className="block text-xs font-normal text-muted">estimación</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-xs leading-5 text-muted">
                Sueldo tabular mensual, base, jornada de 8 horas, sin prestaciones. Actualización del 2,9 % desde el
                16/10/2026.
              </p>
              <details className="mt-4 border-t border-border pt-3 text-xs leading-5 text-muted">
                <summary className="cursor-pointer font-semibold text-primary">
                  Fuentes, verificadas el {formatDateES(SALARY_CHECKED_AT)}
                </summary>
                <ul className="mt-2 space-y-1 border-l-2 border-border pl-3">
                  {Object.values(SALARY_SOURCES).map((source) => (
                    <li key={source.url}>
                      <a href={source.url} className="underline" rel="noopener" target="_blank">
                        {source.label}
                      </a>
                      {sourceDate(source)}
                    </li>
                  ))}
                </ul>
              </details>
            </section>
          ))}

          {privateData && (
            <section className="content-card p-5">
              <h2 className="text-lg font-extrabold">Sueldos anunciados en vacantes</h2>
              <p className="mt-2 text-sm leading-6 text-muted">
                Mediana de {formatMxnRound(privateData.median)} al mes (entre {formatMxnRound(privateData.p25)} y{" "}
                {formatMxnRound(privateData.p75)}) en {privateData.count} vacantes de los últimos 6 meses.
              </p>
            </section>
          )}

          <section className="content-card p-5">
            <h2 className="text-lg font-extrabold">Preguntas frecuentes</h2>
            <dl className="mt-3 space-y-3 text-sm leading-6">
              {faq.map((item) => (
                <div key={item.q}>
                  <dt className="font-semibold">{item.q}</dt>
                  <dd className="text-muted">{item.a}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
