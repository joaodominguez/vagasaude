import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { formatDateLong, formatNaira } from "@/lib/format";
import {
  ADVERT_FIGURES,
  ALL_SOURCES,
  CONHESS_ROWS,
  CONMESS_ROWS,
  GRADE_EXAMPLES,
  MINIMUM_WAGE,
  monthlyOf,
  SALARY_CHECKED_AT,
  SALARY_EFFECTIVE_FROM,
  SRC_CONHESS,
  SRC_CONMESS,
  SRC_FCC,
  SRC_PROFOLIO,
  STATUS_NOTES,
  type CheckStatus,
  type SalarySource,
} from "@/lib/salary-data";
import { absoluteUrl, SITE_NAME } from "@/lib/seo";

export const dynamic = "force-static";
export const revalidate = 3600;

const title = "Health Worker Salaries in Nigeria: CONMESS and CONHESS Tables";
const description =
  "Federal salary tables for doctors (CONMESS) and other health workers (CONHESS) from the NSIWC circulars of 2024, the N70,000 minimum wage, and what adverts quote. Every figure has a source and a date.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/salaries" },
  openGraph: { title, description, url: "/salaries", type: "website", siteName: SITE_NAME, locale: "en_NG" },
};

function kindLabel(s: SalarySource) {
  if (s.kind === "official-scan") return "Official document (scanned PDF)";
  if (s.kind === "official-advert") return "Official advert";
  return "Press / secondary source";
}

function CheckBadge({ status }: { status: CheckStatus }) {
  return (
    <span className={status === "cross-checked" ? "font-bold text-success" : "text-muted"}>
      {status === "cross-checked" ? "Cross-checked" : "Scan only"}
    </span>
  );
}

function Sources({ items, label = "Sources" }: { items: SalarySource[]; label?: string }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer font-bold text-primary">
        {label} ({items.length}) ▸
      </summary>
      <ul className="mt-2 grid gap-2 pl-4">
        {items.map((s) => (
          <li key={s.url} className="leading-6">
            <a href={s.url} rel="noopener noreferrer nofollow" target="_blank" className="font-semibold text-primary hover:underline">
              {s.label}
            </a>
            <span className="block text-muted">
              {kindLabel(s)}, {formatDateLong(s.date)}
              {s.note ? `. ${s.note}` : ""}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

export default function SalariesPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: title,
    description,
    inLanguage: "en-NG",
    url: absoluteUrl("/salaries"),
    dateModified: SALARY_CHECKED_AT,
    publisher: { "@type": "Organization", name: SITE_NAME, url: absoluteUrl("/") },
    citation: ALL_SOURCES.map((s) => ({ "@type": "CreativeWork", name: s.label, url: s.url, datePublished: s.date })),
  };

  return (
    <>
      <Header />
      <main className="min-h-[70vh]">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
        <section className="border-b border-border bg-surface py-8">
          <div className="page-container">
            <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Salaries" }]} />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">Health worker salaries in Nigeria</h1>
            <p className="mt-3 max-w-3xl text-base leading-7 text-muted">
              Federal pay scales for doctors (CONMESS) and other health workers (CONHESS), as published by the National Salaries,
              Incomes and Wages Commission (NSIWC). Figures are in naira per year, effective {formatDateLong(SALARY_EFFECTIVE_FROM)}.
              Checked on {formatDateLong(SALARY_CHECKED_AT)}. We show only what a source gives and we do not estimate.
            </p>
          </div>
        </section>

        <div className="page-container grid gap-8 py-10">
          <section className="content-card p-6" aria-labelledby="mw">
            <h2 id="mw" className="text-xl font-extrabold">National minimum wage</h2>
            <p className="mt-2 text-3xl font-extrabold">{formatNaira(MINIMUM_WAGE.monthly)} <span className="text-base font-semibold text-muted">per month</span></p>
            <p className="mt-2 max-w-3xl text-sm leading-7 text-muted">
              Set by the {MINIMUM_WAGE.law}, signed on {formatDateLong(MINIMUM_WAGE.signed)}, replacing {formatNaira(MINIMUM_WAGE.previous)}.
              It is a floor for all workers, not a health sector salary.
            </p>
            <Sources items={[MINIMUM_WAGE.source]} />
          </section>

          <section className="content-card p-6" aria-labelledby="how">
            <h2 id="how" className="text-xl font-extrabold">How to read the tables</h2>
            <ul className="mt-3 grid max-w-3xl gap-2 text-sm leading-7 text-muted">
              <li><strong className="text-foreground">CONMESS</strong> is the Consolidated Medical Salary Structure, used for doctors and dentists in federal service. <strong className="text-foreground">CONHESS</strong> is the Consolidated Health Salary Structure, used for other federal health workers.</li>
              <li><strong className="text-foreground">Grade</strong> is the row (for example CONMESS 03). <strong className="text-foreground">Step</strong> is the position inside a grade; pay rises step by step within it.</li>
              <li>The same job title can sit on different grades in different hospitals, so check the grade written in the advert. Examples from adverts we track:</li>
            </ul>
            <ul className="mt-2 grid max-w-3xl list-disc gap-1 pl-8 text-sm leading-6 text-muted">
              {GRADE_EXAMPLES.map((g) => (<li key={g.text}>{g.text}</li>))}
            </ul>
            <Sources items={[SRC_FCC]} />
            <p className="mt-3 max-w-3xl text-sm leading-7 text-muted">
              Monthly figures are the annual figure divided by 12 and rounded: our arithmetic, not an official number. The tables
              exclude allowances (such as call duty or hazard), because we have no reliable figures for them.
            </p>
          </section>

          <section className="content-card p-6" aria-labelledby="conmess">
            <h2 id="conmess" className="text-xl font-extrabold">CONMESS: doctors and dentists</h2>
            <p className="mt-1 text-sm text-muted">Annual basic pay in naira, step 1 and last step of each grade. Source: NSIWC circular SWC.04/T/207 (scanned PDF), 23 September 2024.</p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-muted">
                    <th className="py-2 pr-3 font-bold">Grade</th>
                    <th className="py-2 pr-3 font-bold">Steps</th>
                    <th className="py-2 pr-3 text-right font-bold">Step 1 (annual)</th>
                    <th className="py-2 pr-3 text-right font-bold">Last step (annual)</th>
                    <th className="py-2 pr-3 text-right font-bold">Step 1 (monthly)</th>
                    <th className="py-2 font-bold">Check</th>
                  </tr>
                </thead>
                <tbody>
                  {CONMESS_ROWS.map((r) => (
                    <tr key={r.grade} className="border-b border-border align-top">
                      <th scope="row" className="py-2 pr-3 font-bold">{r.grade}{r.note ? <span className="block text-xs font-normal text-muted">{r.note}</span> : null}</th>
                      <td className="py-2 pr-3">{r.steps}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{formatNaira(r.step1)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{r.lastStep ? formatNaira(r.lastStep) : "Single step"}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{formatNaira(monthlyOf(r.step1))}</td>
                      <td className="py-2" title={r.checkNote}><CheckBadge status={r.check} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Sources items={[SRC_CONMESS, SRC_PROFOLIO]} />
          </section>

          <section className="content-card p-6" aria-labelledby="conhess">
            <h2 id="conhess" className="text-xl font-extrabold">CONHESS: other health workers</h2>
            <p className="mt-1 text-sm text-muted">Annual basic pay in naira. Source: NSIWC circular SWC.04/T/210 (scanned PDF), 23 September 2024. The adjustment for health workers is still disputed (see below), so check for newer circulars.</p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-muted">
                    <th className="py-2 pr-3 font-bold">Grade</th>
                    <th className="py-2 pr-3 text-right font-bold">Step 1 (annual)</th>
                    <th className="py-2 pr-3 text-right font-bold">Later step (annual)</th>
                    <th className="py-2 pr-3 text-right font-bold">Step 1 (monthly)</th>
                    <th className="py-2 font-bold">Check</th>
                  </tr>
                </thead>
                <tbody>
                  {CONHESS_ROWS.map((r) => (
                    <tr key={r.grade} className="border-b border-border">
                      <th scope="row" className="py-2 pr-3 font-bold">{r.grade}</th>
                      <td className="py-2 pr-3 text-right tabular-nums">{formatNaira(r.step1)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{formatNaira(r.laterStep.annual)} <span className="text-xs text-muted">(step {r.laterStep.step})</span></td>
                      <td className="py-2 pr-3 text-right tabular-nums">{formatNaira(monthlyOf(r.step1))}</td>
                      <td className="py-2" title={r.checkNote}><CheckBadge status={r.check} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-muted">
              Cross-checked means a second, independent source or table agrees. Scan only means the value was read from the scanned
              PDF and has not yet been confirmed elsewhere; a second visual check is pending.
            </p>
            <Sources items={[SRC_CONHESS]} />
          </section>

          <section className="content-card p-6" aria-labelledby="adverts">
            <h2 id="adverts" className="text-xl font-extrabold">Figures printed in recent adverts</h2>
            <p className="mt-1 max-w-3xl text-sm text-muted">The advert prints these figures without saying whether they are annual or monthly. They fit the annual CONMESS scale, so we assume annual.</p>
            <ul className="mt-3 grid gap-3">
              {ADVERT_FIGURES.map((a) => (
                <li key={a.post} className="text-sm leading-6">
                  <strong>{a.post}</strong>, {a.grade}: {formatNaira(a.amount)} (assumed annual). {a.employer}, advert of {formatDateLong(a.advertDate)}.
                </li>
              ))}
            </ul>
            <Sources items={[SRC_FCC]} />
          </section>

          <section className="content-card p-6" aria-labelledby="status">
            <h2 id="status" className="text-xl font-extrabold">What is still being negotiated</h2>
            <ul className="mt-3 grid max-w-3xl gap-4 text-sm leading-7">
              {STATUS_NOTES.map((n) => (
                <li key={n.date}>
                  <span className="font-bold">{formatDateLong(n.date)}.</span> {n.text}
                  <Sources items={[n.source]} />
                </li>
              ))}
            </ul>
          </section>

          <section className="content-card p-6" aria-labelledby="all">
            <h2 id="all" className="text-xl font-extrabold">All sources</h2>
            <Sources items={ALL_SOURCES} label="All sources" />
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href="/jobs" className="button button-primary">Browse jobs</Link>
              <Link href="/news/doctor-and-nurse-salaries-in-nigeria-conmess-conhess" className="button button-secondary">Read the salary guide</Link>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
