import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { listEmployers } from "@/lib/employers";
import { getJobs } from "@/lib/jobs-data";
import { SITE_NAME } from "@/lib/seo";
import { employerSector, employerStates } from "./helpers";

export const dynamic = "force-static";
export const revalidate = 600;

export async function generateMetadata(): Promise<Metadata> {
  const employers = listEmployers(await getJobs());
  const title = "Healthcare employers hiring in Nigeria: jobs by employer";
  const description = `Hospitals, clinics, NGOs and international organisations with healthcare jobs in Nigeria: ${employers.length} employers with open jobs on ${SITE_NAME}.`;
  return {
    title,
    description,
    alternates: { canonical: "/employers" },
    robots: { index: true, follow: true },
    openGraph: { title, description, url: "/employers", type: "website", siteName: SITE_NAME, locale: "en_NG" },
  };
}

export default async function EmployersIndexPage() {
  const employers = listEmployers(await getJobs());
  return (
    <>
      <Header />
      <main className="min-h-[70vh]">
        <section className="border-b border-border bg-surface py-8">
          <div className="page-container">
            <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Employers", href: "/employers" }]} />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              Healthcare employers hiring in Nigeria
            </h1>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
              {employers.length} hospitals, clinics, NGOs and international organisations with open
              jobs. For each employer you can see its current jobs and the professions and states
              it is hiring in.
            </p>
          </div>
        </section>
        <div className="page-container py-10">
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {employers.map((employer) => {
              const states = employerStates(employer.jobs);
              return (
              <li key={employer.slug}>
                <Link
                  href={employer.path}
                  prefetch={false}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 hover:border-primary"
                >
                  <span className="min-w-0">
                    <span className="block font-semibold">{employer.name}</span>
                    <span className="block text-xs text-muted">
                      {employerSector(employer.jobs)}
                      {states.main ? ` · ${states.main}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm text-muted">{employer.jobs.length} {employer.jobs.length === 1 ? "job" : "jobs"}</span>
                </Link>
              </li>
              );
            })}
          </ul>
        </div>
      </main>
      <Footer />
    </>
  );
}
