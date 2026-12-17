import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import {
  CURRENT_STRIKES,
  PAST_STRIKES_2026,
  PISO_SOURCES,
  STATUS_LABEL,
  STRIKES_CHECKED_AT,
  STRIKES_PUBLISHED_AT,
  allStrikeSources,
  daysSinceConfirmed,
  formatStrikeDate,
  isRunning,
  isUpcoming,
  monthYear,
  sortStrikes,
  type Strike,
  type StrikeSource,
  type StrikeStatus,
} from "@/lib/greves";
import { absoluteUrl, SITE_NAME } from "@/lib/seo";

export const dynamic = "force-static";
export const revalidate = 3600;

const title = `Próximas greves na saúde (${monthYear(STRIKES_CHECKED_AT)}): médicos e enfermeiros`;
const description =
  "Quais greves de médicos, enfermeiros e outros profissionais da saúde estão em curso ou marcadas no Brasil, quais foram evitadas ou terminaram, com datas e a notícia que confirma cada situação.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/greves" },
  openGraph: { title, description, url: "/greves", type: "website", siteName: SITE_NAME, locale: "pt_BR" },
};

/** Texto e cor: o estado nunca depende só da cor. */
const STATUS_CLASS: Record<StrikeStatus, string> = {
  ongoing: "border-danger/40 bg-danger/10 text-danger",
  scheduled: "border-accent/50 bg-accent/15 text-foreground",
  indicated: "border-accent/50 bg-accent/15 text-foreground",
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
  if (strike.status === "scheduled" && strike.plannedDays) return `Marcada para ${strike.plannedDays}`;
  if (strike.status === "indicated") return `Estado de greve noticiado em ${formatStrikeDate(strike.start)}`;
  if (strike.status === "averted" && strike.end) return `Acordo em ${formatStrikeDate(strike.end)}`;
  if (strike.end) return `De ${formatStrikeDate(strike.start)} a ${formatStrikeDate(strike.end)}`;
  return `Desde ${formatStrikeDate(strike.start)}`;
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
        <span className="font-extrabold">Reivindicações: </span>
        {strike.demands}
      </p>
      <p className="mt-3 text-xs leading-5 text-muted">
        Última confirmação em notícia de {formatStrikeDate(strike.lastConfirmed)}
        {age > 7 ? ` (${age} dias antes da nossa verificação; não encontramos nada mais recente)` : ""}.
        {strike.nextCheck ? ` Voltamos a verificar em ${formatStrikeDate(strike.nextCheck)}.` : ""}
      </p>
      <SourceLinks sources={strike.sources} />
    </article>
  );
}

export default function GrevesPage() {
  const strikes = sortStrikes(CURRENT_STRIKES);
  const active = strikes.filter(isRunning);
  const upcoming = strikes.filter(isUpcoming);
  const calm = strikes.filter((s) => !active.includes(s) && !upcoming.includes(s));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: title,
    description,
    url: absoluteUrl("/greves"),
    inLanguage: "pt-BR",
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
            <Breadcrumbs items={[{ label: "Início", href: "/" }, { label: "Greves" }]} />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              Greves na saúde no Brasil
            </h1>
            <p className="mt-2 text-sm font-semibold text-muted">
              Verificado em {formatStrikeDate(STRIKES_CHECKED_AT)}. Atualizado toda semana e nas datas indicadas.
            </p>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
              Greves e paralisações de médicos, enfermeiros, agentes de saúde e outros trabalhadores da saúde pública e
              privada, e os estados de greve que podem levar a uma paralisação. Cada situação vem de uma notícia ou nota
              sindical com data, com link logo abaixo. Se não encontramos notícia mais recente, dizemos isso em vez de
              supor que a greve continua ou acabou. Em greve de saúde, urgência e emergência são mantidas.
            </p>

            <dl className="mt-6 grid max-w-3xl grid-cols-3 gap-3 text-center">
              <div className="rounded-lg border border-border bg-background p-3">
                <dt className="text-xs font-semibold text-muted">Em greve agora</dt>
                <dd className="mt-1 text-2xl font-extrabold tabular-nums">{active.length}</dd>
              </div>
              <div className="rounded-lg border border-border bg-background p-3">
                <dt className="text-xs font-semibold text-muted">Marcadas ou com indicativo</dt>
                <dd className="mt-1 text-2xl font-extrabold tabular-nums">{upcoming.length}</dd>
              </div>
              <div className="rounded-lg border border-border bg-background p-3">
                <dt className="text-xs font-semibold text-muted">Casos acompanhados em 2026</dt>
                <dd className="mt-1 text-2xl font-extrabold tabular-nums">{PAST_STRIKES_2026.length + CURRENT_STRIKES.length}</dd>
              </div>
            </dl>
          </div>
        </section>

        <div className="page-container space-y-10 py-10">
          <section aria-labelledby="agora">
            <h2 id="agora" className="text-xl font-extrabold">
              Em greve agora
            </h2>
            {active.length > 0 ? (
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                {active.map((strike) => (
                  <StrikeCard key={strike.id} strike={strike} />
                ))}
              </div>
            ) : (
              <p className="mt-3 max-w-3xl rounded-lg border border-border bg-surface p-4 text-sm leading-6">
                Em {formatStrikeDate(STRIKES_CHECKED_AT)} não encontramos nenhuma greve de profissionais de saúde
                em curso confirmada por uma notícia com data. Veja abaixo o que está marcado e o que foi evitado.
              </p>
            )}
          </section>

          {upcoming.length > 0 && (
            <section aria-labelledby="marcadas">
              <h2 id="marcadas" className="text-xl font-extrabold">
                Paralisações marcadas e indicativos de greve
              </h2>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                {upcoming.map((strike) => (
                  <StrikeCard key={strike.id} strike={strike} />
                ))}
              </div>
            </section>
          )}

          {calm.length > 0 && (
            <section aria-labelledby="encerradas">
              <h2 id="encerradas" className="text-xl font-extrabold">
                Evitadas, suspensas ou encerradas
              </h2>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                {calm.map((strike) => (
                  <StrikeCard key={strike.id} strike={strike} />
                ))}
              </div>
            </section>
          )}

          <section aria-labelledby="piso" className="content-card p-5">
            <h2 id="piso" className="text-lg font-extrabold">
              Piso da enfermagem
            </h2>
            <p className="mt-2 text-sm leading-6">
              O piso nacional da enfermagem (Lei 14.434/2022) é de R$ 4.750 para enfermeiros, R$ 3.325 para técnicos e
              R$ 2.375 para auxiliares e parteiras, calculado sobre 44 horas semanais. Em 27 de novembro de 2026 o
              Ministério da Saúde revogou a portaria que cortaria em 30% os repasses federais ao piso; a revogação não
              muda os valores. A PEC 19, que passaria a calcular o piso sobre 36 horas semanais, foi aprovada na CCJ do
              Senado em 8 de abril de 2026 e ainda precisa passar pelo plenário do Senado e pela Câmara. Veja quanto
              pagam as vagas em{" "}
              <Link href="/salarios" className="font-semibold text-primary underline">
                Salários na saúde
              </Link>
              .
            </p>
            <SourceLinks sources={PISO_SOURCES} />
          </section>

          <section aria-labelledby="historico" className="content-card p-5">
            <h2 id="historico" className="text-lg font-extrabold">
              Greves em 2026
            </h2>
            <ol className="mt-4 divide-y divide-border">
              {PAST_STRIKES_2026.map((item) => (
                <li key={item.id} className="grid gap-1 py-4 text-sm sm:grid-cols-[9rem_10rem_1fr] sm:gap-4">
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

          <section aria-labelledby="vagas" className="content-card p-5">
            <h2 id="vagas" className="text-lg font-extrabold">
              Procurando vaga na saúde?
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              Uma greve em uma rede não para todos os empregadores. Hospitais, clínicas e laboratórios privados e
              filantrópicos continuam publicando vagas no {SITE_NAME}.
            </p>
            <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold">
              <Link href="/vagas/hoje" className="rounded-lg bg-primary px-4 py-2.5 text-white hover:bg-primary-hover">
                Vagas de hoje
              </Link>
              <Link href="/alertas" className="rounded-lg border border-border px-4 py-2.5 hover:border-primary">
                Criar alerta por e-mail
              </Link>
              <Link href="/concursos" className="rounded-lg border border-border px-4 py-2.5 hover:border-primary">
                Concursos abertos
              </Link>
            </div>
          </section>

          <p className="text-sm leading-6 text-muted">
            Método: incluímos greves, paralisações e estados de greve de serviços públicos e privados de saúde noticiados pela
            imprensa ou pelos sindicatos, com as datas que as notícias dão. Uma greve aparece como &ldquo;Em greve&rdquo; até uma
            notícia dizer que terminou; a linha &ldquo;última confirmação&rdquo; mostra quão recente é a nossa notícia
            mais nova. Redes sociais de sindicatos não servem como única fonte. Viu algo desatualizado?{" "}
            <Link href="/contato" className="underline">
              Avise-nos
            </Link>
            .
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
