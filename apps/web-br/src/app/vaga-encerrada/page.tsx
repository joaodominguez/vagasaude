import type { Metadata } from "next";
import Link from "@/components/site-link";
import { AlertForm } from "@/components/alert-form";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { JobCard } from "@/components/job-card";
import { SearchForm } from "@/components/search-form";
import { SocialAlertLinks } from "@/components/social-alert-links";
import { isSitemapJob } from "@/lib/indexable";
import { getListingJobs } from "@/lib/jobs-data";

/**
 * C5 (04/12, pedido do utilizador: a página 410 «tem de ter o layout do site, header, footer»): página das vagas que
 * deixaram de existir de vez (GONE_JOB_SLUGS, sem registo na base). O proxy pede-a internamente e devolve-a com 410
 * no endereço antigo (lib/gone-page.ts). As vagas encerradas que ainda existem usam a página normal da vaga.
 */
export const metadata: Metadata = {
  title: "Vaga encerrada",
  robots: { index: false, follow: true },
};

export const revalidate = 600;

const SHORTCUTS: Array<[string, string]> = [
  ["/vagas/enfermagem", "Enfermagem"],
  ["/vagas/medicina", "Medicina"],
  ["/vagas/farmacia", "Farmácia"],
  ["/vagas/fisioterapia", "Fisioterapia"],
  ["/vagas/sao-paulo", "São Paulo"],
  ["/vagas/minas-gerais", "Minas Gerais"],
  ["/vagas/rio-de-janeiro", "Rio de Janeiro"],
];

export default async function ClosedJobPage() {
  const jobs = await getListingJobs();
  const recent = jobs.filter((job) => isSitemapJob(job)).slice(0, 8);

  return (
    <>
      <Header />
      <main className="min-h-[70vh]">
        <section className="border-b border-border bg-surface py-10 sm:py-14">
          <div className="page-container max-w-3xl">
            <span className="section-kicker">Vaga encerrada</span>
            <h1 className="mt-3 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              Esta vaga não está mais disponível
            </h1>
            <p className="mt-3 max-w-2xl text-muted">
              O anúncio foi encerrado pela empresa ou pela fonte. Procure outras vagas na saúde ou crie um alerta
              para receber as novas no seu e-mail.
            </p>
            <div className="mt-6">
              <SearchForm />
            </div>
            <ul className="mt-5 flex flex-wrap gap-2" aria-label="Atalhos">
              {SHORTCUTS.map(([href, label]) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="inline-flex rounded-full border border-border bg-background px-3 py-1.5 text-sm font-semibold hover:border-primary hover:text-primary"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {recent.length > 0 && (
          <section className="page-container py-12 sm:py-14">
            <div className="home-head">
              <div>
                <span className="section-kicker">Atualizado diariamente</span>
                <h2 className="section-title">Vagas mais recentes</h2>
              </div>
              <Link href="/vagas/hoje" className="home-more">
                Ver as vagas de hoje
              </Link>
            </div>
            <div className="grid min-w-0 gap-3 md:grid-cols-2">
              {recent.map((job) => (
                <JobCard key={job.slug} job={job} />
              ))}
            </div>
          </section>
        )}

        <section className="page-container pb-14 sm:pb-16">
          <div className="alert-band">
            <div>
              <span className="alert-band-kicker">Alertas grátis</span>
              <h2>Receba as novas vagas antes de todo mundo</h2>
              <p>
                Escolha a profissão e o estado. Enviamos no máximo 2 e-mails por dia e você pode cancelar com um
                clique.
              </p>
              <SocialAlertLinks onDark className="mt-3" />
            </div>
            <AlertForm band />
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
