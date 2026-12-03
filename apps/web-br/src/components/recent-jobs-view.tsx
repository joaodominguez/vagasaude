import Link from "@/components/site-link";
import { Bell } from "lucide-react";
import { AlertForm } from "@/components/alert-form";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { CategoryPagination } from "@/components/category-page-view";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { JobCard } from "@/components/job-card";
import { categoryPath, listCategoryChips } from "@/lib/categories";
import { listEligibleCities } from "@/lib/cities";
import type { Job } from "@/lib/jobs";
import {
  RECENT_PATH,
  buildRecentIntro,
  buildRecentItemListJsonLd,
  recentHeading,
  recentTotalPages,
  sliceRecentPage,
  type RecentSet,
} from "@/lib/recent-jobs";

/** /vagas/hoje: vagas das últimas 48 h, 50 por página, com HTML leve (só cartões e ligações). */
export function RecentJobsView({
  set,
  page = 1,
  allJobs,
}: {
  set: RecentSet;
  page?: number;
  allJobs: Job[];
}) {
  const totalPages = recentTotalPages(set.jobs.length);
  const pageJobs = sliceRecentPage(set.jobs, page);
  const jsonLd = buildRecentItemListJsonLd(set, pageJobs, page);
  const professions = listCategoryChips(allJobs, Number.POSITIVE_INFINITY)
    .filter((c) => c.kind === "profession")
    .slice(0, 8);
  const cities = listEligibleCities(allJobs).slice(0, 10);

  return (
    <>
      <Header />
      <main className="min-h-[70vh]">
        <section className="border-b border-border bg-surface py-8">
          <div className="page-container">
            <Breadcrumbs
              items={[
                { label: "Início", href: "/" },
                { label: "Vagas", href: "/vagas" },
                { label: "Vagas de hoje", href: RECENT_PATH },
                ...(page > 1 ? [{ label: `Página ${page}` }] : []),
              ]}
            />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              {recentHeading(set)}
            </h1>
            {totalPages > 1 && (
              <p className="mt-2 text-sm font-semibold text-muted">
                Página {page} de {totalPages}
              </p>
            )}
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
              {buildRecentIntro(set)}
            </p>
          </div>
        </section>

        <div className="page-container grid min-w-0 grid-cols-[minmax(0,1fr)] gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section className="min-w-0 space-y-3">
            {pageJobs.map((job) => (
              <JobCard key={job.slug} job={job} />
            ))}
            <CategoryPagination basePath={RECENT_PATH} page={page} totalPages={totalPages} />
          </section>

          <aside className="space-y-4">
            <div className="alert-card">
              <h2 className="flex items-center gap-2 font-extrabold">
                <Bell size={18} /> Alerta de novas vagas
              </h2>
              <p className="mt-1.5 text-sm leading-6 text-muted">
                Receba por email as vagas novas da sua profissão e estado.
              </p>
              <div className="mt-4">
                <AlertForm compact defaultDistrict="" defaultProfession="" />
              </div>
            </div>

            <div className="content-card p-5">
              <h2 className="font-extrabold">Por profissão</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {professions.map((item) => (
                  <li key={item.path}>
                    <Link href={item.path} className="font-semibold text-primary hover:underline">
                      {item.profession}
                    </Link>
                  </li>
                ))}
              </ul>
              {cities.length > 0 && (
                <>
                  <h2 className="mt-5 font-extrabold">Por cidade</h2>
                  <ul className="mt-3 space-y-2 text-sm">
                    {cities.map((city) => (
                      <li key={city.path}>
                        <Link href={city.path} className="font-semibold text-primary hover:underline">
                          {city.name} ({city.uf})
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <Link
                href={categoryPath(null, null)}
                className="mt-5 block text-sm font-bold text-primary hover:underline"
              >
                Ver todas as vagas →
              </Link>
            </div>
          </aside>
        </div>
      </main>
      <Footer />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
    </>
  );
}
