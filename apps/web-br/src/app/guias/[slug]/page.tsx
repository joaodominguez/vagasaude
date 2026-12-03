import type { Metadata } from "next";
import Link from "@/components/site-link";
import { notFound } from "next/navigation";
import { AlertForm } from "@/components/alert-form";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import {
  CAREER_GUIDES,
  GUIDE_SOURCES,
  GUIDES_UPDATED,
  computeGuideStats,
  guideBySlug,
  guidePath,
  type GuideContext,
} from "@/lib/career-guides";
import { categoryPath, listEligibleCategories, parentProfession } from "@/lib/categories";
import { getJobs, getListingJobs } from "@/lib/jobs-data";
import {
  SALARY_MIN_SAMPLE,
  getSalaryObservations,
  listSalaryPages,
  roleFromSlug,
  salaryStats,
} from "@/lib/salary-observatory";
import { absoluteUrl, buildOrganizationJsonLd, SITE_NAME, SITE_URL } from "@/lib/seo";

/**
 * E14b (03/12): guias de carreira «Como ser …» (lib/career-guides.ts). Números do dia (ISR de hora em hora);
 * o salário é um resumo com link para o observatório (/salarios/<função>), que continua a ser a página de salário.
 */
export const dynamic = "force-static";
export const revalidate = 3600;

type Params = Promise<{ slug: string }>;

export function generateStaticParams() {
  return CAREER_GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const guide = guideBySlug((await params).slug);
  if (!guide) return { title: "Guia não encontrado", robots: { index: false } };
  const path = guidePath(guide);
  return {
    // Sem o sufixo « | VagaSaúde»: os títulos já têm ~55–62 caracteres.
    title: { absolute: guide.title },
    description: guide.description,
    alternates: { canonical: path },
    robots: { index: true, follow: true },
    openGraph: { title: guide.title, description: guide.description, url: path, type: "article", siteName: SITE_NAME, locale: "pt_BR" },
  };
}

function dateBR(iso: string) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
}

async function buildContext(slug: string): Promise<GuideContext | null> {
  const guide = guideBySlug(slug);
  const role = guide ? roleFromSlug(guide.roleSlug) : null;
  if (!guide || !role) return null;
  const norm = (t: string) => t.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const matches = (title: string) => role.pattern.test(norm(title || ""));
  const jobs = await getJobs();
  const stats = computeGuideStats(jobs, matches);
  const eligible = new Set(listEligibleCategories(await getListingJobs()).map((ref) => ref.path));
  const hub = categoryPath(guide.profession, null);
  const states = stats.states.map((s) => {
    const path = categoryPath(guide.profession, s.label);
    return { ...s, href: eligible.has(path) ? path : null };
  });
  const salaryPage = (await listSalaryPages()).find((p) => p.role.slug === guide.roleSlug && !p.district) ?? null;
  // Mesma amostra do observatório (anúncios dos últimos 180 dias, ativos e expirados, deduplicados).
  const all = (await getSalaryObservations()).filter((o) => o.role.slug === guide.roleSlug);
  const sample = all.length >= SALARY_MIN_SAMPLE ? all : null;
  const technicianRole = guide.roleSlug === "auxiliar-de-enfermagem" ? roleFromSlug("tecnico-de-enfermagem") : null;
  return {
    count: stats.count,
    states,
    cities: stats.cities,
    employers: stats.employers,
    jobsHref: eligible.has(hub) ? hub : "/vagas",
    salaryHref: salaryPage ? salaryPage.path : null,
    salary: sample && salaryPage ? (({ count, median, p25, p75 }) => ({ count, median, p25, p75 }))(salaryStats(sample)) : null,
    ...(technicianRole
      ? { technicianCount: computeGuideStats(jobs, (t) => technicianRole.pattern.test(norm(t || ""))).count }
      : {}),
  };
}

export default async function GuidePage({ params }: { params: Params }) {
  const { slug } = await params;
  const guide = guideBySlug(slug);
  const ctx = guide ? await buildContext(slug) : null;
  if (!guide || !ctx) notFound();

  const sections = guide.sections(ctx);
  const faq = guide.faq(ctx);
  const sourceKeys = [...new Set(sections.flatMap((s) => s.sources))];
  const url = absoluteUrl(guidePath(guide));
  const organization = buildOrganizationJsonLd();
  const articleLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    headline: guide.title.slice(0, 110),
    description: guide.description,
    datePublished: GUIDES_UPDATED,
    dateModified: GUIDES_UPDATED,
    inLanguage: "pt-BR",
    author: { "@type": "Organization", name: `${SITE_NAME} — Quase`, url: SITE_URL },
    publisher: { "@type": "Organization", name: organization.name, url: organization.url, logo: { "@type": "ImageObject", url: organization.logo } },
    citation: sourceKeys.map((k) => GUIDE_SOURCES[k].url),
  };
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((item) => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })),
  };

  return (
    <>
      <Header />
      <main className="page-container py-8 sm:py-12">
        <Breadcrumbs
          items={[
            { label: "Início", href: "/" },
            { label: `Vagas de ${guide.profession}`, href: ctx.jobsHref },
            { label: guide.h1 },
          ]}
        />
        <article className="news-article">
          <header>
            <h1 className="text-3xl font-extrabold leading-tight tracking-[-0.045em] sm:text-4xl">{guide.h1}</h1>
            <p className="mt-3 text-lg leading-7 text-muted">{guide.description}</p>
            <p className="mt-3 text-sm text-muted">
              Por {SITE_NAME} · Atualizado em <time dateTime={GUIDES_UPDATED}>{dateBR(GUIDES_UPDATED)}</time> · números das vagas
              atualizados todos os dias
            </p>
          </header>

          <div className="news-prose">
            {sections.map((section) => (
              <section key={section.h2}>
                <h2>{section.h2}</h2>
                {section.paragraphs.map((p) => (
                  <p key={p}>{p}</p>
                ))}
                {section.h2.startsWith("Salário") && ctx.salaryHref && (
                  <p>
                    <Link href={ctx.salaryHref}>Ver o salário de {guide.label} por estado e empregador</Link>
                  </p>
                )}
                {section.h2.startsWith("Onde há vagas") && (
                  <>
                    {ctx.states.some((s) => s.href) && (
                      <ul>
                        {ctx.states
                          .filter((s) => s.href)
                          .map((s) => (
                            <li key={s.label}>
                              <Link href={s.href as string}>
                                Vagas de {guide.label} em {s.label}
                              </Link>{" "}
                              ({s.count})
                            </li>
                          ))}
                      </ul>
                    )}
                    <p>
                      <Link href={ctx.jobsHref}>Ver todas as vagas de {guide.label}</Link>
                    </p>
                  </>
                )}
              </section>
            ))}
          </div>

          <section className="content-card mt-8 p-5" aria-labelledby="faq">
            <h2 id="faq" className="text-lg font-extrabold">
              Perguntas frequentes
            </h2>
            <div className="mt-4 space-y-5">
              {faq.map((item) => (
                <div key={item.q}>
                  <h3 className="font-bold">{item.q}</h3>
                  <p className="mt-1 text-sm leading-6 text-muted">{item.a}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="alert-card mt-8">
            <h2 className="font-extrabold">Receba vagas de {guide.label} por e-mail</h2>
            <AlertForm compact defaultProfession={parentProfession(guide.profession) ?? guide.profession} />
          </section>

          {sourceKeys.length > 0 && (
            <section className="mt-10" aria-labelledby="fontes">
              <h2 id="fontes" className="text-lg font-extrabold">
                Fontes
              </h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm">
                {sourceKeys.map((k) => (
                  <li key={k}>
                    <a href={GUIDE_SOURCES[k].url} target="_blank" rel="noopener noreferrer" className="underline">
                      {GUIDE_SOURCES[k].label}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </article>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      </main>
      <Footer />
    </>
  );
}
