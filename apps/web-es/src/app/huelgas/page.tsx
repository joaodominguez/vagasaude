import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import {
  CURRENT_STRIKES,
  PAST_STRIKES_2026,
  STATUS_LABEL,
  STRIKES_CHECKED_AT,
  STRIKES_PUBLISHED_AT,
  allStrikeSources,
  daysSinceConfirmed,
  formatStrikeDate,
  isRunning,
  monthYear,
  sortStrikes,
  type Strike,
  type StrikeSource,
  type StrikeStatus,
} from "@/lib/huelgas";
import { absoluteUrl, SITE_NAME } from "@/lib/seo";

export const dynamic = "force-static";
export const revalidate = 3600;

const title = `Paro IMSS y médicos residentes: paros y protestas en salud en ${monthYear(STRIKES_CHECKED_AT)}`;
const description =
  "Si hay paros del personal de salud en México (IMSS, ISSSTE, hospitales y médicos residentes), qué movilizaciones siguen y qué pasó en 2026, con fechas y la nota que respalda cada dato.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/huelgas" },
  openGraph: { title, description, url: "/huelgas", type: "website", siteName: SITE_NAME, locale: "es_MX" },
};

/** Texto más color: el estado nunca depende solo del color. */
const STATUS_CLASS: Record<StrikeStatus, string> = {
  ongoing: "border-danger/40 bg-danger/10 text-danger",
  "warning-strike": "border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  announced: "border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  protest: "border-primary/40 bg-primary/10 text-primary",
  averted: "border-success/40 bg-success-soft text-success",
  suspended: "border-success/40 bg-success-soft text-success",
  ended: "border-border bg-background text-muted",
};

function StatusBadge({ status }: { status: StrikeStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wider ${STATUS_CLASS[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

function SourceLinks({ sources }: { sources: StrikeSource[] }) {
  return (
    <ul className="mt-2 space-y-1 text-xs leading-5 text-muted">
      {sources.map((source) => (
        <li key={source.url}>
          <a href={source.url} className="underline hover:text-primary" rel="noopener" target="_blank">
            {source.label}
          </a>
          , {formatStrikeDate(source.published)}
        </li>
      ))}
    </ul>
  );
}

function dates(strike: Strike): string {
  if (strike.status === "announced") {
    return strike.end
      ? `Anunciado el ${formatStrikeDate(strike.start)}, previsto hasta el ${formatStrikeDate(strike.end)}`
      : `Anunciado el ${formatStrikeDate(strike.start)}, sin fecha`;
  }
  if (strike.status === "warning-strike" && strike.end) {
    return `Anunciado del ${formatStrikeDate(strike.start)} al ${formatStrikeDate(strike.end)}`;
  }
  if (strike.status === "averted") return `Proceso iniciado el ${formatStrikeDate(strike.start)}`;
  if (strike.status === "protest") return `Movilizaciones desde el ${formatStrikeDate(strike.start)}`;
  if (strike.end) return `Del ${formatStrikeDate(strike.start)} al ${formatStrikeDate(strike.end)}`;
  return `Desde el ${formatStrikeDate(strike.start)}`;
}

function StrikeCard({ strike }: { strike: Strike }) {
  const age = daysSinceConfirmed(strike);
  return (
    <article id={strike.id} className="content-card scroll-mt-24 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={strike.status} />
        <span className="text-xs font-semibold text-muted">{dates(strike)}</span>
      </div>
      <h3 className="mt-3 text-lg font-extrabold">
        {strike.union}
        <span className="block text-sm font-semibold text-muted">{strike.unionFull}</span>
      </h3>
      <p className="mt-3 text-sm font-semibold leading-6">{strike.scope}</p>
      <p className="mt-2 text-sm leading-6">{strike.summary}</p>
      <p className="mt-2 text-sm leading-6">
        <span className="font-extrabold">Demandas: </span>
        {strike.demands}
      </p>
      <p className="mt-3 text-xs leading-5 text-muted">
        Última confirmación en una nota del {formatStrikeDate(strike.lastConfirmed)}
        {age > 7 ? ` (${age} días antes de nuestra revisión; no encontramos nada más reciente)` : ""}.
        {strike.nextCheck ? ` Volveremos a revisar el ${formatStrikeDate(strike.nextCheck)}.` : ""}
      </p>
      <SourceLinks sources={strike.sources} />
      {strike.guide && (
        <p className="mt-3 text-sm font-semibold">
          <Link href={strike.guide.href} className="text-primary underline">
            {strike.guide.label}
          </Link>
        </p>
      )}
    </article>
  );
}

export default function HuelgasPage() {
  const strikes = sortStrikes(CURRENT_STRIKES);
  const active = strikes.filter((s) => isRunning(s));
  // Paros anunciados, y paros de advertencia cuyos días ya pasaron pero cuyo desenlace no se ha publicado.
  const pending = strikes.filter((s) => !isRunning(s) && (s.status === "announced" || s.status === "warning-strike"));
  const protests = strikes.filter((s) => s.status === "protest");
  const calm = strikes.filter((s) => !active.includes(s) && !pending.includes(s) && !protests.includes(s));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: title,
    description,
    url: absoluteUrl("/huelgas"),
    inLanguage: "es-MX",
    datePublished: STRIKES_PUBLISHED_AT,
    dateModified: STRIKES_CHECKED_AT,
    isPartOf: { "@type": "WebSite", name: SITE_NAME },
    citation: allStrikeSources().map((source) => ({
      "@type": "CreativeWork",
      name: source.label,
      url: source.url,
      datePublished: source.published,
    })),
  };

  return (
    <>
      <Header />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <main className="min-h-[70vh]">
        <section className="border-b border-border bg-surface py-8">
          <div className="page-container">
            <Breadcrumbs items={[{ label: "Inicio", href: "/" }, { label: "Paros y huelgas" }]} />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              Paros y protestas en el sector salud en México
            </h1>
            <p className="mt-2 text-sm font-semibold text-muted">
              Revisado el {formatStrikeDate(STRIKES_CHECKED_AT)}. Se actualiza cada semana y en las fechas indicadas.
            </p>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
              Paros del personal de salud (IMSS, ISSSTE, IMSS-Bienestar, Secretaría de Salud y médicos residentes) y las
              movilizaciones que pueden llevar a uno. Cada dato sale de una nota de prensa con fecha, enlazada debajo de
              cada elemento. Si no encontramos una nota más reciente, lo decimos en lugar de suponer.
            </p>

            <dl className="mt-6 grid max-w-3xl grid-cols-3 gap-3 text-center">
              <div className="rounded-lg border border-border bg-background p-3">
                <dt className="text-xs font-semibold text-muted">En paro ahora</dt>
                <dd className="mt-1 text-2xl font-extrabold tabular-nums">{active.length}</dd>
              </div>
              <div className="rounded-lg border border-border bg-background p-3">
                <dt className="text-xs font-semibold text-muted">Movilizaciones sin paro</dt>
                <dd className="mt-1 text-2xl font-extrabold tabular-nums">{protests.length}</dd>
              </div>
              <div className="rounded-lg border border-border bg-background p-3">
                <dt className="text-xs font-semibold text-muted">Hechos en 2026</dt>
                <dd className="mt-1 text-2xl font-extrabold tabular-nums">{PAST_STRIKES_2026.length}</dd>
              </div>
            </dl>
          </div>
        </section>

        <div className="page-container space-y-10 py-10">
          <section aria-labelledby="ahora">
            <h2 id="ahora" className="text-xl font-extrabold">
              En paro ahora
            </h2>
            {active.length > 0 ? (
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                {active.map((strike) => (
                  <StrikeCard key={strike.id} strike={strike} />
                ))}
              </div>
            ) : (
              <p className="mt-3 max-w-3xl rounded-lg border border-border bg-surface p-4 text-sm leading-6">
                Al {formatStrikeDate(STRIKES_CHECKED_AT)} no encontramos ningún paro del personal de salud en curso
                confirmado por una nota con fecha. Si tu unidad anuncia uno, confírmalo con tu jefatura o tu delegación
                sindical.
              </p>
            )}
          </section>

          {pending.length > 0 && (
            <section aria-labelledby="anunciados">
              <h2 id="anunciados" className="text-xl font-extrabold">
                Paros anunciados
              </h2>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                {pending.map((strike) => (
                  <StrikeCard key={strike.id} strike={strike} />
                ))}
              </div>
            </section>
          )}

          {protests.length > 0 && (
            <section aria-labelledby="movilizaciones">
              <h2 id="movilizaciones" className="text-xl font-extrabold">
                Movilizaciones sin paro
              </h2>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                {protests.map((strike) => (
                  <StrikeCard key={strike.id} strike={strike} />
                ))}
              </div>
            </section>
          )}

          {calm.length > 0 && (
            <section aria-labelledby="evitados">
              <h2 id="evitados" className="text-xl font-extrabold">
                Evitados, suspendidos o terminados
              </h2>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                {calm.map((strike) => (
                  <StrikeCard key={strike.id} strike={strike} />
                ))}
              </div>
            </section>
          )}

          <section aria-labelledby="historial" className="content-card p-5">
            <h2 id="historial" className="text-lg font-extrabold">
              Paros y protestas en 2026
            </h2>
            <ol className="mt-4 divide-y divide-border">
              {PAST_STRIKES_2026.map((item) => (
                <li key={item.id} className="grid gap-1 py-4 text-sm sm:grid-cols-[10rem_10rem_1fr] sm:gap-4">
                  <p className="font-semibold">{item.period}</p>
                  <p className="font-extrabold sm:font-semibold">{item.union}</p>
                  <div>
                    <p className="leading-6">{item.what}</p>
                    <SourceLinks sources={item.sources} />
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="empleo" className="content-card p-5">
            <h2 id="empleo" className="text-lg font-extrabold">
              ¿Buscas trabajo en salud?
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              Un paro o una protesta en una institución no detiene a todos los empleadores. Hospitales privados, clínicas,
              laboratorios y farmacias siguen publicando vacantes en {SITE_NAME}.
            </p>
            <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold">
              <Link href="/empleo/hoy" className="rounded-lg bg-primary px-4 py-2.5 text-white hover:bg-primary-hover">
                Vacantes de hoy
              </Link>
              <Link href="/alertas" className="rounded-lg border border-border px-4 py-2.5 hover:border-primary">
                Crear alerta por correo
              </Link>
              <Link href="/salarios" className="rounded-lg border border-border px-4 py-2.5 hover:border-primary">
                Salarios en salud
              </Link>
            </div>
          </section>

          <p className="text-sm leading-6 text-muted">
            Método: incluimos paros y movilizaciones del personal de salud publicados en la prensa, con las fechas que
            dan las notas. Una marcha o asamblea aparece como &ldquo;Movilización sin paro&rdquo;. Un paro aparece como &ldquo;En paro&rdquo; hasta que una nota diga que se levantó;
            la línea &ldquo;última confirmación&rdquo; indica qué tan reciente es nuestra nota más nueva. Las redes
            sociales sindicales no se usan como única fuente. ¿Ves algo desactualizado?{" "}
            <Link href="/quienes-somos" className="underline">
              Avísanos
            </Link>
            .
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
