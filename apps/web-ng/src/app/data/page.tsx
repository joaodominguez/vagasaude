import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { categoryPath, isCategoryEligible } from "@/lib/categories";
import { contractBucket } from "@/lib/contracts";
import { listEmployers } from "@/lib/employers";
import { formatDateLong, LOCALE } from "@/lib/format";
import type { Job } from "@/lib/jobs";
import { getJobs } from "@/lib/jobs-data";
import { stateShort } from "@/lib/locative";
import { absoluteUrl, SITE_NAME, SITE_URL } from "@/lib/seo";

export const dynamic = "force-static";
export const revalidate = 3600;

const title = "Healthcare jobs market in Nigeria: an overview of open jobs";
const description =
  "How many healthcare jobs are open in Nigeria, in which states, for which professions, on which contracts and which employers are hiring most. Updated regularly from real adverts.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/data" },
  openGraph: { title, description, url: "/data", type: "website", siteName: SITE_NAME, locale: "en_NG" },
};

const int = (value: number) => value.toLocaleString(LOCALE);
const pct = (share: number) =>
  share > 0 && share < 0.001
    ? "<0.1%"
    : share.toLocaleString(LOCALE, {
        style: "percent",
        minimumFractionDigits: share > 0 && share < 0.1 ? 1 : 0,
        maximumFractionDigits: share > 0 && share < 0.1 ? 1 : 0,
      });

type PanoramaRow = {
  label: string;
  count: number;
  /** Share of the total (0-1). */
  share: number;
  /** Site page with these jobs (only if it exists and qualifies). */
  href: string | null;
};

const DAY_MS = 86_400_000;
/** Jobs without a state of their own (national or remote) appear as "Nigeria". */
const NATIONAL = "Nigeria";

function tally(jobs: Job[], key: (job: Job) => string | null | undefined) {
  const counts = new Map<string, number>();
  for (const job of jobs) {
    const value = key(job)?.trim();
    if (!value) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en"));
}

function toRows(
  entries: Array<[string, number]>,
  total: number,
  hrefFor: (label: string) => string | null = () => null,
  labelFor: (label: string) => string = (label) => label,
): PanoramaRow[] {
  return entries.map(([label, count]) => ({
    label: labelFor(label),
    count,
    share: total ? count / total : 0,
    href: hrefFor(label),
  }));
}

/** Aggregate numbers of the open jobs, computed from the same list used by listings and category pages. */
async function getPanorama() {
  const jobs = await getJobs();
  const total = jobs.length;
  const now = Date.now();

  const byState = toRows(
    tally(jobs, (job) => job.district),
    total,
    (state) => (state !== NATIONAL && isCategoryEligible(jobs, null, state) ? categoryPath(null, state) : null),
    (state) => (state === NATIONAL ? "Nigeria (national or remote)" : stateShort(state)),
  );
  const byProfession = toRows(
    tally(jobs, (job) => job.profession),
    total,
    (profession) =>
      profession !== "Other" && isCategoryEligible(jobs, profession, null) ? categoryPath(profession, null) : null,
  );
  const employers = listEmployers(jobs);
  const topEmployers: PanoramaRow[] = employers.slice(0, 15).map((employer) => ({
    label: employer.name,
    count: employer.jobs.length,
    share: total ? employer.jobs.length / total : 0,
    href: employer.path,
  }));
  const bySector = toRows(tally(jobs, (job) => job.sector), total);
  const byContract = toRows(
    tally(jobs, (job) => contractBucket(job.contract)),
    total,
  );

  const withSalary = jobs.filter((job) => !!job.salary && job.salary.trim() !== "").length;
  const lastWeek = jobs.filter((job) => {
    const published = Date.parse(job.publishedAt);
    return !Number.isNaN(published) && now - published <= 7 * DAY_MS && published <= now;
  }).length;
  const companies = new Set(jobs.map((job) => (job.company || "").trim().toLowerCase()).filter(Boolean)).size;
  const sources = new Set(jobs.map((job) => job.source).filter(Boolean)).size;

  return {
    generatedAt: new Date(now),
    total,
    companies,
    employerPages: employers.length,
    states: byState.filter((row) => !row.label.startsWith(NATIONAL)).length,
    sources,
    lastWeek,
    withSalary,
    withSalaryShare: total ? withSalary / total : 0,
    byState,
    byProfession: byProfession.slice(0, 15),
    professions: byProfession.length,
    topEmployers,
    bySector,
    byContract,
  };
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="content-card p-4">
      <p className="text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">{value}</p>
      <p className="mt-1 text-xs leading-5 text-muted sm:text-sm">{label}</p>
    </div>
  );
}

function RowsTable({
  heading,
  caption,
  rows,
  labelHeader,
}: {
  heading: string;
  caption?: string;
  rows: PanoramaRow[];
  labelHeader: string;
}) {
  const max = rows.reduce((m, row) => Math.max(m, row.share), 0);
  return (
    <section className="content-card overflow-x-auto p-5">
      <h2 className="text-lg font-extrabold">{heading}</h2>
      {caption && <p className="mt-1 text-sm leading-6 text-muted">{caption}</p>}
      <table className="mt-4 w-full min-w-[20rem] text-left text-sm">
        <thead className="text-xs uppercase tracking-wider text-muted">
          <tr>
            <th className="pb-2 font-extrabold">{labelHeader}</th>
            <th className="pb-2 text-right font-extrabold">Jobs</th>
            <th className="pb-2 pl-3 text-right font-extrabold">% of total</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-t border-border align-middle">
              <td className="py-2.5 pr-3">
                {row.href ? (
                  <Link prefetch={false} href={row.href} className="font-semibold text-primary hover:underline">
                    {row.label}
                  </Link>
                ) : (
                  <span className="font-semibold">{row.label}</span>
                )}
                <div className="mt-1.5 h-1.5 w-full max-w-xs rounded-full bg-primary-soft" aria-hidden="true">
                  <div
                    className="h-1.5 rounded-full bg-primary"
                    style={{ width: `${Math.max(max ? (row.share / max) * 100 : 0, 1.5)}%` }}
                  />
                </div>
              </td>
              <td className="py-2.5 text-right font-semibold tabular-nums">{int(row.count)}</td>
              <td className="py-2.5 pl-3 text-right text-muted tabular-nums">{pct(row.share)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default async function DataPage() {
  const data = await getPanorama();
  const dateLabel = formatDateLong(data.generatedAt);
  const isoDate = data.generatedAt.toISOString().slice(0, 10);
  const citation = `Source: ${SITE_NAME}, "Healthcare jobs market in Nigeria: an overview of open jobs" (${SITE_URL.replace(/^https?:\/\//, "")}/data), data of ${dateLabel}.`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: "Overview of open healthcare jobs in Nigeria",
    description: `Number of open healthcare jobs in Nigeria, by state, profession, sector, contract type and employer, calculated from the open jobs gathered by ${SITE_NAME} (hospitals, health employers, NGOs, international organisations and official portals). Includes the share of jobs whose advert states a salary.`,
    url: absoluteUrl("/data"),
    creator: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
    isAccessibleForFree: true,
    license: "https://creativecommons.org/licenses/by/4.0/",
    inLanguage: "en-NG",
    spatialCoverage: { "@type": "Place", name: "Nigeria" },
    temporalCoverage: isoDate,
    dateModified: data.generatedAt.toISOString(),
    variableMeasured: [
      "Open jobs by state",
      "Open jobs by profession",
      "Open jobs by employer",
      "Open jobs by sector",
      "Open jobs by contract type",
      "Share of jobs whose advert states a salary",
    ],
    keywords: ["healthcare jobs Nigeria", "health jobs market Nigeria", "nursing jobs Nigeria", "jobs by state"],
  };

  return (
    <>
      <Header />
      <main className="min-h-[70vh]">
        <section className="border-b border-border bg-surface py-8">
          <div className="page-container">
            <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Data" }]} />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              Healthcare jobs market in Nigeria: an overview of open jobs
            </h1>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
              How many healthcare jobs are open right now, in which states, for which professions and who is hiring most.
              The numbers come from the open jobs that {SITE_NAME} gathers from hospitals, health employers, NGOs,
              international organisations and official portals, and are refreshed regularly. Data of{" "}
              <strong>{dateLabel}</strong>.
            </p>
          </div>
        </section>

        <div className="page-container space-y-6 py-10">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat value={int(data.total)} label="open healthcare jobs" />
            <Stat value={int(data.companies)} label="employers with jobs" />
            <Stat value={int(data.lastWeek)} label="jobs published in the last 7 days" />
            <Stat value={pct(data.withSalaryShare)} label="of jobs state a salary in the advert" />
          </div>

          <RowsTable
            heading="Jobs by state"
            caption={`The ${int(data.total)} open jobs, across ${data.states} ${data.states === 1 ? "state" : "states"}; "Nigeria" collects national or remote jobs with no state.`}
            labelHeader="State"
            rows={data.byState}
          />

          <RowsTable
            heading="Jobs by profession"
            caption={
              data.professions > data.byProfession.length
                ? `The ${data.byProfession.length} areas with most jobs, out of ${data.professions} in total.`
                : `All ${data.professions} areas, from the one with most jobs to the one with fewest.`
            }
            labelHeader="Profession"
            rows={data.byProfession}
          />

          <RowsTable
            heading="Employers with most jobs"
            caption={`The 15 employers with most open jobs. See the ${data.employerPages} with a page of their own in Employers.`}
            labelHeader="Employer"
            rows={data.topEmployers}
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <RowsTable heading="By sector" labelHeader="Sector" rows={data.bySector} />
            <RowsTable
              heading="By contract type"
              caption="As stated by the employer; many adverts do not state the contract."
              labelHeader="Contract"
              rows={data.byContract}
            />
          </div>

          {data.withSalary > 0 ? (
            <section className="content-card p-5">
              <h2 className="text-lg font-extrabold">Salaries</h2>
              <p className="mt-2 text-sm leading-7 text-muted">
                {int(data.withSalary)} of {int(data.total)} jobs ({pct(data.withSalaryShare)}) state a salary in the
                advert. We show a salary only when the advert gives it. For public-sector pay scales, see{" "}
                <Link href="/salaries" className="font-semibold text-primary hover:underline">
                  Salaries in healthcare
                </Link>
                .
              </p>
            </section>
          ) : null}

          <section className="content-card p-5">
            <h2 className="text-lg font-extrabold">How to cite this data</h2>
            <p className="mt-2 text-sm leading-7 text-muted">
              You may use these numbers freely in articles, reports and studies, as long as you cite the source with a
              link to this page:
            </p>
            <p className="mt-3 rounded-xl border border-border bg-surface px-4 py-3 text-sm leading-6">
              {citation}
            </p>
          </section>

          <section className="text-sm leading-7 text-muted">
            <h2 className="text-base font-extrabold">Methodology</h2>
            <p className="mt-2">
              We count the jobs that are open on {SITE_NAME} at the time of the update, coming from {data.sources}{" "}
              {data.sources === 1 ? "source" : "sources"}: hospitals, health employers, NGOs, international
              organisations and official portals. Each job counts once: repostings of the same job are grouped, and
              jobs that are closed or have not been refreshed for more than 7 days are not counted. State, profession,
              sector and contract type follow the information in the advert itself; &quot;Not specified&quot; means the
              advert does not state the contract. A salary counts only when the advert states one. The numbers change
              during the day as jobs are refreshed.
            </p>
          </section>
        </div>
      </main>
      <Footer />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </>
  );
}
