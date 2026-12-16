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
  STRIKE_CONTEXT,
  allStrikeSources,
  daysSinceConfirmed,
  formatStrikeDate,
  isRunning,
  monthYear,
  sortStrikes,
  type Strike,
  type StrikeSource,
  type StrikeStatus,
} from "@/lib/strikes";
import { absoluteUrl, SITE_NAME } from "@/lib/seo";

export const dynamic = "force-static";
export const revalidate = 3600;

const title = `NARD, JOHESU and other health worker strikes in Nigeria: status in ${monthYear(STRIKES_CHECKED_AT)}`;
const description =
  "Which doctors' and health workers' unions are on strike in Nigeria now, which deadlines are running and which strikes were called off, with dates and the report behind each status.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/strikes" },
  openGraph: { title, description, url: "/strikes", type: "website", siteName: SITE_NAME, locale: "en_NG" },
};

/** Text label plus colour: the status never relies on colour alone. */
const STATUS_CLASS: Record<StrikeStatus, string> = {
  ongoing: "border-danger/40 bg-danger/10 text-danger",
  "warning-strike": "border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  ultimatum: "border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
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
  if (strike.status === "ultimatum" && strike.end) {
    return `Issued ${formatStrikeDate(strike.start)}, expires ${formatStrikeDate(strike.end)}`;
  }
  if (strike.status === "averted") return `Process began ${formatStrikeDate(strike.start)}`;
  if (strike.status === "warning-strike" && strike.end) {
    return `Announced for ${formatStrikeDate(strike.start)} to ${formatStrikeDate(strike.end)}`;
  }
  if (strike.end) return `${formatStrikeDate(strike.start)} to ${formatStrikeDate(strike.end)}`;
  return `Since ${formatStrikeDate(strike.start)}`;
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
        <span className="font-extrabold">Demands: </span>
        {strike.demands}
      </p>
      <p className="mt-3 text-xs leading-5 text-muted">
        Last confirmed in a report dated {formatStrikeDate(strike.lastConfirmed)}
        {age > 7 ? ` (${age} days before our check; no newer report found)` : ""}.
        {strike.nextCheck ? ` We will check again on ${formatStrikeDate(strike.nextCheck)}.` : ""}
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

export default function StrikesPage() {
  const strikes = sortStrikes(CURRENT_STRIKES);
  const active = strikes.filter((s) => isRunning(s));
  // Ultimatums, and warning strikes whose announced days are over but whose outcome is not yet reported.
  const pending = strikes.filter((s) => !isRunning(s) && (s.status === "ultimatum" || s.status === "warning-strike"));
  const calm = strikes.filter((s) => !active.includes(s) && !pending.includes(s));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: title,
    description,
    url: absoluteUrl("/strikes"),
    inLanguage: "en-NG",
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
            <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Strikes" }]} />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              Health worker strikes in Nigeria
            </h1>
            <p className="mt-2 text-sm font-semibold text-muted">
              Checked on {formatStrikeDate(STRIKES_CHECKED_AT)}. Updated every week, and on the deadlines below.
            </p>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
              Strikes and deadlines from resident doctors (NARD), JOHESU, nurses, medical lecturers and state doctors&apos;
              associations. Each status comes from a dated union statement or press report, linked under each item.
              When we cannot find a newer report, we say so rather than guess whether a strike is still on.
            </p>

            <dl className="mt-6 grid max-w-3xl grid-cols-3 gap-3 text-center">
              <div className="rounded-lg border border-border bg-background p-3">
                <dt className="text-xs font-semibold text-muted">On strike now</dt>
                <dd className="mt-1 text-2xl font-extrabold tabular-nums">{active.length}</dd>
              </div>
              <div className="rounded-lg border border-border bg-background p-3">
                <dt className="text-xs font-semibold text-muted">Ultimatums and warnings</dt>
                <dd className="mt-1 text-2xl font-extrabold tabular-nums">{pending.length}</dd>
              </div>
              <div className="rounded-lg border border-border bg-background p-3">
                <dt className="text-xs font-semibold text-muted">Averted or ended</dt>
                <dd className="mt-1 text-2xl font-extrabold tabular-nums">{calm.length}</dd>
              </div>
            </dl>
          </div>
        </section>

        <div className="page-container space-y-10 py-10">
          <section aria-labelledby="now">
            <h2 id="now" className="text-xl font-extrabold">
              On strike now
            </h2>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              {active.map((strike) => (
                <StrikeCard key={strike.id} strike={strike} />
              ))}
            </div>
          </section>

          {pending.length > 0 && (
            <section aria-labelledby="ultimatums">
              <h2 id="ultimatums" className="text-xl font-extrabold">
                Ultimatums and warning strikes to watch
              </h2>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                {pending.map((strike) => (
                  <StrikeCard key={strike.id} strike={strike} />
                ))}
              </div>
            </section>
          )}

          {calm.length > 0 && (
            <section aria-labelledby="averted">
              <h2 id="averted" className="text-xl font-extrabold">
                Averted, suspended or ended
              </h2>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                {calm.map((strike) => (
                  <StrikeCard key={strike.id} strike={strike} />
                ))}
              </div>
            </section>
          )}

          <section aria-labelledby="context" className="rounded-lg border border-border bg-surface p-5 text-sm leading-6">
            <h2 id="context" className="font-extrabold">
              Also relevant
            </h2>
            <p className="mt-1">{STRIKE_CONTEXT.text}</p>
            <SourceLinks sources={[STRIKE_CONTEXT.source]} />
            <p className="mt-2 font-semibold">
              <Link href={STRIKE_CONTEXT.guide.href} className="text-primary underline">
                {STRIKE_CONTEXT.guide.label}
              </Link>
            </p>
          </section>

          <section aria-labelledby="history" className="content-card p-5">
            <h2 id="history" className="text-lg font-extrabold">
              Earlier in 2026
            </h2>
            <ol className="mt-4 divide-y divide-border">
              {PAST_STRIKES_2026.map((item) => (
                <li key={item.id} className="grid gap-1 py-4 text-sm sm:grid-cols-[11rem_9rem_1fr] sm:gap-4">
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

          <section aria-labelledby="next" className="content-card p-5">
            <h2 id="next" className="text-lg font-extrabold">
              Looking for work?
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              A strike in one union or state does not stop every employer. Private hospitals, NGOs and other health
              employers keep posting jobs on MedJobs.
            </p>
            <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold">
              <Link href="/jobs/today" className="rounded-lg bg-primary px-4 py-2.5 text-white hover:bg-primary-hover">
                Latest health jobs
              </Link>
              <Link href="/alerts" className="rounded-lg border border-border px-4 py-2.5 hover:border-primary">
                Get job alerts by email
              </Link>
              <Link href="/salaries" className="rounded-lg border border-border px-4 py-2.5 hover:border-primary">
                Doctor and nurse salaries
              </Link>
            </div>
          </section>

          <p className="text-sm leading-6 text-muted">
            Method: we list national strikes and branch or state strikes reported in the national press, with the
            dates the reports give. A strike shows as &ldquo;On strike&rdquo; until a report says it was suspended
            or called off; the &ldquo;last confirmed&rdquo; line shows how recent our latest report is. Union
            websites and social media accounts are not used as the only source. Spotted something out of date?{" "}
            <Link href="/contact" className="underline">
              Tell us
            </Link>
            .
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
