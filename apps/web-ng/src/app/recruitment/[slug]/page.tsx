import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/site-link";
import { ExternalLink } from "lucide-react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { deadlineText, statusClass } from "@/components/exercise-card";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { ScamNotice } from "@/components/scam-notice";
import { exercisePath, exerciseStatus, getExercise, isProbablyClosed, listExercises, STATUS_LABEL } from "@/lib/recruitment";
import { absoluteUrl, SITE_NAME, truncateMeta } from "@/lib/seo";
import { formatDateLong } from "@/lib/format";
import { stateShort } from "@/lib/locative";
import { categoryPath } from "@/lib/categories";

export const revalidate = 600;
export const dynamicParams = true;

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return [];
}

const APPLY_LABEL = {
  portal: "Online portal",
  form: "Online form",
  email: "Email (see the official advert)",
  paper: "Paper application (see the official advert)",
  unknown: "See the official advert",
} as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const exercise = getExercise(slug);
  if (!exercise) return { title: "Recruitment exercise not found", robots: { index: false, follow: false } };
  const status = exerciseStatus(exercise);
  const title = truncateMeta(`${exercise.title}${status === "closed" ? " (closed)" : ""}`, 90);
  const description = truncateMeta(exercise.summary, 160);
  return {
    title,
    description,
    alternates: { canonical: exercisePath(slug) },
    openGraph: { title: `${title} | ${SITE_NAME}`, description, url: exercisePath(slug), type: "article", siteName: SITE_NAME, locale: "en_NG" },
    robots: { index: true, follow: true },
  };
}

export default async function ExercisePage({ params }: Props) {
  const { slug } = await params;
  const exercise = getExercise(slug);
  if (!exercise) notFound();
  const status = exerciseStatus(exercise);
  const probablyClosed = isProbablyClosed(exercise);
  const others = listExercises().filter((item) => item.slug !== slug).slice(0, 3);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: truncateMeta(exercise.title, 110),
    description: truncateMeta(exercise.summary, 200),
    inLanguage: "en-NG",
    datePublished: exercise.adDate ?? exercise.lastVerified,
    dateModified: exercise.lastVerified,
    mainEntityOfPage: absoluteUrl(exercisePath(slug)),
    author: { "@type": "Organization", name: SITE_NAME, url: absoluteUrl("/") },
    publisher: { "@type": "Organization", name: SITE_NAME, url: absoluteUrl("/") },
    about: { "@type": "Organization", name: exercise.organisation, url: exercise.officialUrl },
    citation: [exercise.officialUrl, ...exercise.newsSources.map((source) => source.url)],
  };
  const facts: Array<[string, string]> = [
    ["Body", exercise.organisation],
    ["Type", `${exercise.level === "federal" ? "Federal" : "State"} · ${exercise.bodyType}`],
    ...(exercise.state ? ([["State", stateShort(exercise.state)]] as Array<[string, string]>) : []),
    ...(exercise.adDate ? ([["Advert date", formatDateLong(`${exercise.adDate}T12:00:00+01:00`)]] as Array<[string, string]>) : []),
    ["Deadline", deadlineText(exercise)],
    ...(exercise.positions ? ([["Posts", exercise.positions]] as Array<[string, string]>) : []),
    ["How to apply", APPLY_LABEL[exercise.applyMethod]],
    ["Last checked", formatDateLong(`${exercise.lastVerified}T12:00:00+01:00`)],
  ];
  return (
    <>
      <Header />
      <main className="page-container py-10 sm:py-14">
        <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Recruitment", href: "/recruitment" }, { label: exercise.organisation }]} />
        <article className="mx-auto max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className={statusClass(status)}>{STATUS_LABEL[status]}</span>
            <span className="tag">{exercise.level === "federal" ? "Federal" : "State"}</span>
          </div>
          <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-[-0.045em] sm:text-4xl">{exercise.title}</h1>

          {status === "closed" && (
            <p className="content-card mt-5 border-red-500/40 bg-red-50 p-4 text-sm leading-6 dark:bg-red-950/30">
              <strong>This exercise is closed{probablyClosed ? " (probably)" : ""}.</strong>{" "}
              {probablyClosed
                ? "The advert's deadline is relative and our estimate has passed. Check the official advert before assuming it is closed."
                : "It stays here as a record."}{" "}
              See open exercises on the <Link href="/recruitment" className="font-semibold text-primary hover:underline">recruitment page</Link>.
            </p>
          )}
          {status === "announced" && (
            <p className="content-card mt-5 p-4 text-sm leading-6">
              <strong>Announced only.</strong> We found no official portal or advert with a deadline, so there is nothing to apply for yet.
            </p>
          )}

          <p className="mt-5 text-base leading-7">{exercise.summary}</p>

          <section className="mt-8" aria-labelledby="facts">
            <h2 id="facts" className="text-lg font-extrabold">Key facts</h2>
            <dl className="mt-3 divide-y divide-border rounded-2xl border border-border text-sm">
              {facts.map(([label, value]) => (
                <div key={label} className="grid gap-1 px-4 py-3 sm:grid-cols-[10rem_1fr]">
                  <dt className="font-bold text-muted">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            {exercise.closingBasis && <p className="mt-3 text-sm leading-6 text-muted">Deadline note: {exercise.closingBasis}</p>}
          </section>

          {exercise.roles.length > 0 && (
            <section className="mt-8" aria-labelledby="roles">
              <h2 id="roles" className="text-lg font-extrabold">Posts mentioned</h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-6">
                {exercise.roles.map((role) => (
                  <li key={role}>{role}</li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-muted">
                This is a summary. The official advert has the complete list, requirements and instructions.
              </p>
            </section>
          )}

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a href={exercise.officialUrl} target="_blank" rel="noopener noreferrer" className="button button-primary inline-flex items-center gap-2">
              Open the official source <ExternalLink size={16} aria-hidden="true" />
            </a>
            {exercise.applyUrl && exercise.applyUrl !== exercise.officialUrl && (
              <a href={exercise.applyUrl} target="_blank" rel="noopener noreferrer" className="button inline-flex items-center gap-2">
                Official application link <ExternalLink size={16} aria-hidden="true" />
              </a>
            )}
          </div>

          <div className="mt-8">
            <ScamNotice />
          </div>

          {exercise.newsSources.length > 0 && (
            <section className="mt-8" aria-labelledby="sources">
              <h2 id="sources" className="text-lg font-extrabold">Sources</h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm">
                <li>
                  <a href={exercise.officialUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">
                    Official: {exercise.organisation}
                  </a>
                </li>
                {exercise.newsSources.map((source) => (
                  <li key={source.url}>
                    <a href={source.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">
                      {source.label}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="mt-10" aria-labelledby="related">
            <h2 id="related" className="text-lg font-extrabold">Keep looking</h2>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm font-bold">
              <Link href="/jobs" className="text-primary hover:underline">All healthcare jobs →</Link>
              <Link href={categoryPath("Doctors", null)} className="text-primary hover:underline">Doctor jobs →</Link>
              <Link href={categoryPath("Nursing & Midwifery", null)} className="text-primary hover:underline">Nursing jobs →</Link>
              <Link href="/salaries" className="text-primary hover:underline">CONMESS and CONHESS salaries →</Link>
            </div>
            {others.length > 0 && (
              <ul className="mt-4 list-disc space-y-1.5 pl-5 text-sm">
                {others.map((item) => (
                  <li key={item.slug}>
                    <Link href={exercisePath(item.slug)} className="font-semibold text-primary hover:underline">{item.title}</Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </article>
      </main>
      <Footer />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </>
  );
}
