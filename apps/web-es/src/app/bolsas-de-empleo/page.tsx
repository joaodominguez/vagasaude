import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import {
  BOLSA_LEGAL_SOURCE,
  BOLSA_SERVICES,
  BOLSAS_CHECKED_AT,
  BOLSAS_PUBLISHED_AT,
  formatDateES,
} from "@/lib/bolsas-empleo";
import { categoryPath, isCategoryEligible } from "@/lib/categories";
import { getJobs } from "@/lib/jobs-data";
import { listOposiciones } from "@/lib/oposiciones";
import { SITE_NAME, SITE_URL } from "@/lib/seo";

/**
 * C8 (04/12): directorio de las bolsas de empleo de sanidad por comunidad autónoma — enlace oficial de cada servicio
 * de salud (verificado) + ofertas abiertas hoy en el catálogo. Datos en lib/bolsas-empleo.ts.
 */
export const dynamic = "force-static";
export const revalidate = 600;

const TITLE = "Bolsas de empleo de sanidad 2026 por comunidad";
const DESCRIPTION =
  "Enlace oficial a la bolsa de empleo temporal de cada servicio de salud (SAS, SERMAS, ICS, Osakidetza…) y las ofertas sanitarias abiertas hoy en cada comunidad.";
const PATH = "/bolsas-de-empleo";
const GUIDE_PATH = "/noticias/bolsas-empleo-sanidad-comunidades";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: { title: TITLE, description: DESCRIPTION, url: PATH, type: "website", siteName: SITE_NAME, locale: "es_ES" },
};

const NUM = new Intl.NumberFormat("es-ES", { useGrouping: "always" });

/** «4 de diciembre de 2026» */
function longDateES(iso: string) {
  return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );
}

export default async function BolsasDeEmpleoPage() {
  const jobs = await getJobs();
  const bolsaCalls = listOposiciones(jobs).filter((item) => item.type === "bolsa");
  const rows = BOLSA_SERVICES.map((service) => {
    const open = service.regions.reduce((sum, region) => sum + jobs.filter((job) => job.district === region).length, 0);
    const calls = bolsaCalls.filter((item) => item.job.district && service.regions.includes(item.job.district)).length;
    // Enlace a la landing de la comunidad solo si existe (≥ mínimo de ofertas); Ceuta y Melilla: la de Ceuta.
    const region = service.regions.find((r) => isCategoryEligible(jobs, null, r)) ?? null;
    return { service, open, calls, href: region ? categoryPath(null, region) : null };
  });
  const totalOpen = rows.reduce((sum, row) => sum + row.open, 0);
  const sources = [...BOLSA_SERVICES.map((s) => ({ label: `${s.label} (${s.acronym}) — ${s.linkLabel}`, url: s.url })), BOLSA_LEGAL_SOURCE];
  const pageUrl = `${SITE_URL}${PATH}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": pageUrl,
    url: pageUrl,
    name: TITLE,
    description: DESCRIPTION,
    inLanguage: "es-ES",
    datePublished: BOLSAS_PUBLISHED_AT,
    dateModified: BOLSAS_CHECKED_AT,
    isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL },
    citation: sources.map((source) => ({ "@type": "CreativeWork", name: source.label, url: source.url })),
  };

  return (
    <>
      <Header />
      <main className="min-h-[70vh]">
        <section className="border-b border-border bg-surface py-8">
          <div className="page-container">
            <Breadcrumbs items={[{ label: "Inicio", href: "/" }, { label: "Bolsas de empleo" }]} />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              Bolsas de empleo de sanidad por comunidad
            </h1>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
              Cada servicio de salud tiene su propia bolsa de empleo temporal para cubrir sustituciones, interinidades y
              contratos eventuales. Aquí tienes el enlace oficial de las 18 bolsas y las{" "}
              <strong className="text-foreground">{NUM.format(totalOpen)} ofertas sanitarias</strong> abiertas hoy en
              cada comunidad.
            </p>
            <p className="mt-3 text-xs text-muted">
              Enlaces oficiales verificados el{" "}
              <time dateTime={BOLSAS_CHECKED_AT}>{longDateES(BOLSAS_CHECKED_AT)}</time>
            </p>
          </div>
        </section>

        <div className="page-container space-y-6 py-10">
          <section className="content-card min-w-0 p-5">
            <h2 className="text-lg font-extrabold">Bolsa de cada servicio de salud</h2>

            {/* Ordenador: tabla. */}
            <div className="mt-4 hidden overflow-x-auto sm:block">
              <table className="w-full text-left text-sm tabular-nums">
                <thead className="text-[0.7rem] uppercase tracking-wider text-muted">
                  <tr className="border-b border-border">
                    <th className="whitespace-nowrap pb-2 pr-4 font-extrabold">Comunidad</th>
                    <th className="whitespace-nowrap pb-2 pr-4 font-extrabold">Servicio de salud</th>
                    <th className="whitespace-nowrap pb-2 pr-4 font-extrabold">Bolsa oficial</th>
                    <th className="whitespace-nowrap pb-2 pl-4 text-right font-extrabold">Ofertas abiertas</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ service, open, calls, href }) => (
                    <tr key={service.label} className="border-b border-border align-top last:border-0">
                      <td className="py-3 pr-4 font-semibold">{service.label}</td>
                      <td className="py-3 pr-4">
                        {service.service}
                        <span className="block text-xs text-muted">{service.acronym}</span>
                      </td>
                      <td className="py-3 pr-4">
                        <a href={service.url} className="font-semibold text-primary underline-offset-2 hover:underline" rel="noopener" target="_blank">
                          {service.linkLabel} ↗
                        </a>
                        {calls > 0 && (
                          <span className="block text-xs text-muted">
                            {calls} {calls === 1 ? "convocatoria de bolsa abierta" : "convocatorias de bolsa abiertas"} en{" "}
                            <Link href="/oposiciones" className="underline">
                              oposiciones
                            </Link>
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-3 pl-4 text-right">
                        {href ? (
                          <Link href={href} className="font-semibold text-primary hover:underline">
                            {NUM.format(open)}
                          </Link>
                        ) : (
                          <span className="text-muted">{NUM.format(open)}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Móvil: lista. */}
            <ul className="mt-4 divide-y divide-border sm:hidden">
              {rows.map(({ service, open, calls, href }) => (
                <li key={service.label} className="py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold">{service.label}</span>
                    {href ? (
                      <Link href={href} className="whitespace-nowrap text-sm font-semibold text-primary tabular-nums">
                        {NUM.format(open)} ofertas
                      </Link>
                    ) : (
                      <span className="whitespace-nowrap text-sm text-muted tabular-nums">{NUM.format(open)} ofertas</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-muted">
                    {service.service} ({service.acronym})
                  </p>
                  <a href={service.url} className="mt-1 inline-block text-sm font-semibold text-primary" rel="noopener" target="_blank">
                    {service.linkLabel} ↗
                  </a>
                  {calls > 0 && (
                    <p className="text-xs text-muted">
                      {calls} {calls === 1 ? "convocatoria de bolsa abierta" : "convocatorias de bolsa abiertas"}
                    </p>
                  )}
                </li>
              ))}
            </ul>

            <p className="mt-3 text-xs leading-5 text-muted">
              «Ofertas abiertas»: ofertas sanitarias publicadas hoy en VacantesSalud en esa comunidad (públicas y privadas).
              Las bolsas se gestionan en la web de cada servicio de salud: VacantesSalud no inscribe en ninguna bolsa.
            </p>

            <details className="group mt-4 border-t border-border pt-3 text-xs leading-5 text-muted">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-1.5 gap-y-0.5 [&::-webkit-details-marker]:hidden">
                <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 text-primary">
                  <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>Fuentes oficiales verificadas el {formatDateES(BOLSAS_CHECKED_AT)}</span>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-primary underline-offset-2 group-hover:underline">
                  Ver fuentes ({sources.length})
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
                  </li>
                ))}
              </ul>
            </details>
          </section>

          <section className="content-card p-5">
            <h2 className="text-lg font-extrabold">Cómo funcionan las bolsas de empleo del SNS</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-muted">
              <li>
                Sirven para contratar personal estatutario temporal (interinos, sustitutos y eventuales) cuando no hay
                plazas cubiertas por oposición. Las regula el Estatuto Marco (Ley 55/2003) y las bases de cada servicio
                de salud.
              </li>
              <li>
                La inscripción suele ser electrónica y por categoría. La lista se ordena por un baremo de méritos
                (experiencia, formación y, en muchas comunidades, la nota de la última oposición).
              </li>
              <li>
                Los llamamientos se hacen por orden de lista. Los plazos de actualización de méritos, los cortes y las
                penalizaciones por rechazar ofertas cambian de una comunidad a otra: mandan siempre las bases oficiales.
              </li>
            </ul>
            <p className="mt-3 text-sm">
              <Link href={GUIDE_PATH} className="font-semibold text-primary hover:underline">
                Guía: cómo inscribirse, autobaremo, cortes y llamamientos →
              </Link>
            </p>
          </section>

          <section className="grid gap-4 sm:grid-cols-2">
            <Link href="/oposiciones" className="content-card block p-5 transition hover:border-primary">
              <span className="section-kicker">Oposiciones</span>
              <p className="mt-1 font-extrabold">
                {NUM.format(bolsaCalls.length)} convocatorias de bolsa y todas las oposiciones abiertas
              </p>
              <p className="mt-1 text-sm text-muted">OPE y bolsas del BOE y de los boletines autonómicos, con las bases oficiales.</p>
            </Link>
            <Link href="/salarios" className="content-card block p-5 transition hover:border-primary">
              <span className="section-kicker">Salarios</span>
              <p className="mt-1 font-extrabold">Cuánto cobra el personal sanitario en cada servicio de salud</p>
              <p className="mt-1 text-sm text-muted">Tablas oficiales 2026 y simulador de sueldo neto.</p>
            </Link>
          </section>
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
