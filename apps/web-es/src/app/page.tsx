import Link from "@/components/site-link";
import { ArrowRight, BriefcaseMedical } from "lucide-react";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { Partners } from "@/components/partners";
import { AlertForm } from "@/components/alert-form";
import { SocialAlertLinks } from "@/components/social-alert-links";
import { JobIcon } from "@/components/profession-icon";
import { JobCard } from "@/components/job-card";
import { MexicoJobsMap } from "@/components/mexico-jobs-map";
import { SearchForm } from "@/components/search-form";
import {
  categoryPath,
  isCategoryEligible,
  listCategoryChips,
} from "@/lib/categories";
import { getJobs } from "@/lib/jobs-data";
import { professions } from "@/lib/jobs";
import { formatNewsDate, listArticles, newsCategoryLabel, newsPath, newsThumb } from "@/lib/news";
import { buildHomeMetadata } from "@/lib/seo";
import { isSitemapJob } from "@/lib/sitemap-jobs";
import { entryTime, listRecentJobs, RECENT_PATH } from "@/lib/recent-jobs";
import { freshnessLabel, homePaths, listHomeAreas } from "@/lib/home-sections";
import { employerPath } from "@/lib/employers";
import {
  listEligibleConvocatorias,
  listConvocatorias,
  convocatoriasPath,
  professionLower,
} from "@/lib/convocatorias";

// Soft-expire alineado con el Data Cache de jobs (ingesta ≤2 min).
export const revalidate = 120;

export async function generateMetadata() {
  const jobs = await getJobs();
  return buildHomeMetadata(jobs.length);
}

export default async function Home() {
  const jobs = await getJobs();
  // Solo vacantes indexables (las del jobs.xml), más recientes primero: enlaces directos para Googlebot.
  const recentJobs = [...jobs]
    .filter((job) => isSitemapJob(job))
    .sort((a, b) => {
      const byEntry = entryTime(b) - entryTime(a);
      if (byEntry !== 0) return byEntry;
      return a.title.localeCompare(b.title, "es");
    })
    .slice(0, 12);
  const todaySet = listRecentJobs(jobs);
  const districtCounts = jobs.reduce<Record<string, number>>((acc, job) => {
    const key = job.district || "México";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
  // Todas las landings de profesión y de estado (enlaces internos para Google).
  const categoryChips = listCategoryChips(jobs, Number.POSITIVE_INFINITY);
  const latestNews = listArticles().slice(0, 3);
  const convocatorias = listConvocatorias(jobs);
  const convocatoriaRefs = listEligibleConvocatorias(convocatorias).filter(
    (ref) => !ref.district,
  );
  const professionCategoríass = categoryChips.filter((c) => c.kind === "profession");
  const districtCategoríass = categoryChips.filter((c) => c.kind === "district");
  const areas = listHomeAreas(jobs);
  const { publicPath, privatePath } = homePaths(jobs);
  const sourceCount = new Set(jobs.map((job) => job.source).filter(Boolean)).size;
  const freshness = freshnessLabel(jobs);
  const nf = new Intl.NumberFormat("es-MX");

  return (
    <>
      <Header />
      <main>
        <section className="hero-section">
          <div className="page-container relative z-10">
            <div className="mx-auto max-w-4xl text-center">
              <span className="eyebrow">
                <BriefcaseMedical size={15} />
                Empleo en salud, simplificado
              </span>
              <h1 className="hero-title">
                Tu próxima oportunidad
                <br className="hidden sm:block" /> en <b>salud</b> empieza aquí.
              </h1>
              <p className="hero-copy">
                Todas las vacantes sanitarias de México en un solo sitio.
              </p>
            </div>

            <div className="mx-auto mt-8 max-w-[52rem]">
              <SearchForm />
              {jobs.length > 0 && (
                <p className="trust-line" aria-label="El sitio en cifras">
                  <span>
                    <b>{nf.format(jobs.length)}</b> vacantes activas
                  </span>
                  {sourceCount > 1 && (
                    <span>
                      <b>{sourceCount}</b> fuentes, del IMSS y el ISSSTE a los hospitales privados
                    </span>
                  )}
                  {freshness && <span className="live-dot">{freshness}</span>}
                </p>
              )}
              <nav className="popular-links" aria-label="Búsquedas populares">
                {professions.slice(0, 6).map((profession) => {
                  const href = isCategoryEligible(jobs, profession, null)
                    ? categoryPath(profession, null)
                    : `/empleo?profesion=${encodeURIComponent(profession)}`;
                  return (
                    <Link prefetch={false} key={profession} href={href}>
                      {profession}
                    </Link>
                  );
                })}
              </nav>
            </div>
          </div>
        </section>

        {areas.length > 0 && (
          <section className="page-container pt-14 sm:pt-16">
            <div className="home-head">
              <div>
                <span className="section-kicker">Por área</span>
                <h2 className="section-title">¿Qué área buscas?</h2>
              </div>
              <Link href="/empleo" className="home-more">
                Todas las profesiones <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
            <div className="area-grid">
              {areas.map((area) => (
                <Link key={area.key} href={area.href} className="area-card" prefetch={false}>
                  <JobIcon profession={area.iconProfession} />
                  <span className="min-w-0">
                    <strong>{area.label}</strong>
                    <span className="area-count">
                      {nf.format(area.count)} {area.count === 1 ? "vacante" : "vacantes"}
                    </span>
                    <span className="area-desc">{area.description}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="page-container py-14 sm:py-16">
          <div className="home-head">
            <div>
              <span className="section-kicker">Actualizado a diario</span>
              <h2 className="section-title">Vacantes más recientes</h2>
            </div>
            <Link href={RECENT_PATH} className="home-more">
              {todaySet.hours <= 48
                ? `Ver las ${nf.format(todaySet.jobs.length)} vacantes de hoy`
                : `Ver las ${nf.format(todaySet.jobs.length)} vacantes más recientes`}{" "}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>

          {recentJobs.length > 0 ? (
            <div className="grid min-w-0 gap-3 md:grid-cols-2">
              {recentJobs.map((job) => (
                <JobCard key={job.slug} job={job} />
              ))}
            </div>
          ) : (
            <div className="content-card px-6 py-12 text-center">
              <h3 className="text-lg font-extrabold">
                Estamos reuniendo las primeras vacantes
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
                Ahora mismo no hay vacantes publicadas. Crea una alerta y te
                escribimos en cuanto lleguen las primeras.
              </p>
              <Link className="button button-primary mt-6 inline-flex" href="/alertas">
                Crear alerta
              </Link>
            </div>
          )}
          {recentJobs.length > 0 && (
            <p className="mt-5 text-sm">
              <Link href="/empleo" className="home-more">
                Ver las {nf.format(jobs.length)} vacantes <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </p>
          )}
        </section>

        <section id="alertas" className="page-container pb-14 sm:pb-16">
          <div className="alert-band">
            <div>
              <span className="alert-band-kicker">Alertas gratuitas</span>
              <h2>Recibe las vacantes nuevas antes que nadie</h2>
              <p>
                Elige profesión y estado. Te escribimos como máximo 2 veces al día y puedes
                darte de baja con un clic.
              </p>
              <SocialAlertLinks onDark className="mt-3" />
            </div>
            <AlertForm band />
          </div>
        </section>

        {jobs.length > 0 && (
          <section className="page-container pb-14 sm:pb-16">
            <div className="home-head">
              <div>
                <span className="section-kicker">Por estado</span>
                <h2 className="section-title">Vacantes en México</h2>
              </div>
              <Link href="/empleo" className="home-more">
                Todos los estados <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
            <MexicoJobsMap counts={districtCounts} total={jobs.length} />
          </section>
        )}

        {jobs.length > 0 && (
          <section className="page-container pb-14 sm:pb-16">
            <div className="home-head">
              <div>
                <span className="section-kicker">Público o privado</span>
                <h2 className="section-title">Dos caminos en la salud</h2>
              </div>
            </div>
            <div className="paths-grid">
              <div className="path-card">
                <h3>
                  Sector público <span>{nf.format(publicPath.count)} vacantes</span>
                </h3>
                <p>Convocatorias del IMSS, IMSS-Bienestar, ISSSTE, secretarías estatales de salud y hospitales públicos.</p>
                {publicPath.employers.length > 0 && (
                  <div className="mini-list">
                    {publicPath.employers.map((employer) => (
                      <Link prefetch={false} key={employer.slug} href={employerPath(employer.slug)}>
                        {employer.name} <span>{employer.jobs.length}</span>
                      </Link>
                    ))}
                  </div>
                )}
                <Link href="/convocatorias" className="home-more">
                  Ver convocatorias abiertas <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
              <div className="path-card">
                <h3>
                  Privado y asociaciones <span>{nf.format(privatePath.count)} vacantes</span>
                </h3>
                <p>Hospitales y clínicas privadas, laboratorios, farmacias y asociaciones civiles de salud.</p>
                {privatePath.employers.length > 0 && (
                  <div className="mini-list">
                    {privatePath.employers.map((employer) => (
                      <Link prefetch={false} key={employer.slug} href={employerPath(employer.slug)}>
                        {employer.name} <span>{employer.jobs.length}</span>
                      </Link>
                    ))}
                  </div>
                )}
                <Link href="/empresas" className="home-more">
                  Ver todas las empresas <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </section>
        )}

        {convocatorias.length > 0 && (
          <section className="page-container pb-14 sm:pb-16">
            <div className="home-head">
              <div>
                <span className="section-kicker">Empleo público</span>
                <h2 className="section-title">Convocatorias abiertas</h2>
                <p className="mt-2 text-sm text-muted">
                  {convocatorias.length}{" "}
                  {convocatorias.length === 1
                    ? "convocatoria pública o bolsa de trabajo"
                    : "convocatorias públicas y bolsas de trabajo"}
                  , con enlace a las bases oficiales.
                </p>
              </div>
              <Link href="/convocatorias" className="home-more">
                Ver todas las convocatorias <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
            <div className="grid min-w-0 gap-3 md:grid-cols-2">
              {convocatorias.slice(0, 4).map(({ job }) => (
                <JobCard key={job.slug} job={job} />
              ))}
            </div>
            {convocatoriaRefs.length > 0 && (
              <div className="explore-links mt-5">
                {convocatoriaRefs.map((ref) => (
                  <Link prefetch={false} key={ref.path} href={convocatoriasPath(ref.profession)}>
                    Convocatorias de {professionLower(ref.profession ?? "")} ({ref.count})
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}

        {latestNews.length > 0 && (
          <section className="page-container pb-14 sm:pb-16">
            <div className="home-head">
              <div>
                <span className="section-kicker">Mercado laboral</span>
                <h2 className="section-title">Últimas noticias</h2>
              </div>
              <Link href="/noticias" className="home-more">
                Todas las noticias <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
            <div className="news-grid">
              {latestNews.map((article) => (
                <Link key={article.slug} href={newsPath(article.slug)} prefetch={false}>
                  {article.image && (
                    <span className="news-grid-img">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={newsThumb(article.image)} alt="" width={640} height={360} loading="lazy" decoding="async" />
                    </span>
                  )}
                  <span className="news-grid-body">
                    <small>
                      {newsCategoryLabel(article.category)} ·{" "}
                      <time dateTime={article.date}>{formatNewsDate(article.date)}</time>
                    </small>
                    <strong>{article.title}</strong>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {categoryChips.length > 0 && (
          <section id="sobre" className="page-container pb-14 sm:pb-16">
            <span className="section-kicker">Categorías</span>
            <h2 className="section-title">Explorar por profesión y estado</h2>
            {professionCategoríass.length > 0 && (
              <>
                <h3 className="mt-6 text-sm font-extrabold uppercase tracking-wider text-muted">
                  Por profesión
                </h3>
                <div className="explore-links">
                  {professionCategoríass.map((category) => (
                    <Link prefetch={false} key={category.path} href={category.path}>
                      {category.profession}
                    </Link>
                  ))}
                </div>
              </>
            )}
            {districtCategoríass.length > 0 && (
              <>
                <h3 className="mt-6 text-sm font-extrabold uppercase tracking-wider text-muted">
                  Por estado
                </h3>
                <div className="explore-links">
                  {districtCategoríass.map((category) => (
                    <Link prefetch={false} key={category.path} href={category.path}>
                      {category.district}
                    </Link>
                  ))}
                </div>
              </>
            )}
          </section>
        )}
      </main>
      <Partners />
      <Footer />
    </>
  );
}
