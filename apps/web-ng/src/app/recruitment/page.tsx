import type { Metadata } from "next";
import Link from "@/components/site-link";
import { ExternalLink } from "lucide-react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { ExerciseCard } from "@/components/exercise-card";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { ScamNotice } from "@/components/scam-notice";
import { exerciseStatus, listExercises, sortExercises, type ExerciseStatus } from "@/lib/recruitment";
import { REFERENCE_PORTALS } from "@/lib/sources";
import { SITE_NAME, absoluteUrl } from "@/lib/seo";
import { formatDateLong } from "@/lib/format";

export const revalidate = 600;

const TITLE = "Health recruitment in Nigeria: federal and state exercises";
const DESCRIPTION =
  "Track health-sector recruitment exercises in Nigeria: teaching hospitals, federal and state bodies. Deadlines, posts, official links and scam warnings. Updated from official adverts.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/recruitment" },
  openGraph: { title: `${TITLE} | ${SITE_NAME}`, description: DESCRIPTION, url: "/recruitment", type: "website", locale: "en_NG" },
  robots: { index: true, follow: true },
};

const GROUPS: Array<{ status: ExerciseStatus[]; title: string; intro: string }> = [
  { status: ["closing_soon", "open"], title: "Open now", intro: "Exercises whose official advert is still accepting applications, or whose deadline we could not show as passed." },
  { status: ["announced"], title: "Announced, no official portal yet", intro: "Government announcements. There is nothing to apply for until an official advert or portal appears." },
  { status: ["closed"], title: "Closed (archive)", intro: "Closed exercises stay here so you can see how each body recruits and when it tends to advertise." },
];

export default function RecruitmentPage() {
  // eslint-disable-next-line react-hooks/purity -- server component with time-based ISR, the clock is intended
  const now = Date.now();
  const all = sortExercises(listExercises(), now);
  const lastChecked = all.map((e) => e.lastVerified).sort().at(-1);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: TITLE,
    description: DESCRIPTION,
    url: absoluteUrl("/recruitment"),
    inLanguage: "en-NG",
    isPartOf: { "@type": "WebSite", name: SITE_NAME, url: absoluteUrl("/") },
    ...(lastChecked ? { dateModified: lastChecked } : {}),
  };
  return (
    <>
      <Header />
      <main className="page-container py-10 sm:py-14">
        <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Recruitment" }]} />
        <p className="section-kicker">Recruitment exercises</p>
        <h1 className="text-3xl font-extrabold leading-tight tracking-[-0.045em] sm:text-4xl">{TITLE}</h1>
        <p className="mt-4 max-w-3xl text-base leading-7 text-muted">
          Public hospitals and health agencies often advertise many posts in a single notice. We list those notices here, not as
          individual jobs: each page summarises the advert and links to the official source, where you apply. Single jobs with
          their own application link are on the <Link href="/jobs" className="font-semibold text-primary hover:underline">jobs page</Link>.
          {lastChecked ? ` Last checked ${formatDateLong(`${lastChecked}T12:00:00+01:00`)}.` : ""}
        </p>
        <div className="mt-6 max-w-3xl">
          <ScamNotice />
        </div>

        {GROUPS.map((group) => {
          const items = all.filter((exercise) => group.status.includes(exerciseStatus(exercise, now)));
          if (items.length === 0) return null;
          return (
            <section key={group.title} className="mt-12" aria-labelledby={`g-${group.status[0]}`}>
              <h2 id={`g-${group.status[0]}`} className="section-title">
                {group.title} <span className="text-base font-semibold text-muted">({items.length})</span>
              </h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">{group.intro}</p>
              <div className="mt-5 grid min-w-0 gap-4 md:grid-cols-2">
                {items.map((exercise) => (
                  <ExerciseCard key={exercise.slug} exercise={exercise} />
                ))}
              </div>
            </section>
          );
        })}

        <section className="mt-12" aria-labelledby="official">
          <h2 id="official" className="section-title">Official portals</h2>
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {REFERENCE_PORTALS.map((portal) => (
              <li key={portal.url} className="content-card p-4 text-sm leading-6">
                <a href={portal.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-bold text-primary hover:underline">
                  {portal.name} <ExternalLink size={14} aria-hidden="true" />
                </a>
                <p className="mt-1 text-muted">{portal.note}</p>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-sm leading-6 text-muted">
            How we choose what to list: an exercise needs an official link. Where an advert gives a relative deadline such as
            &ldquo;6 weeks from the advert date&rdquo;, we show our estimate as an estimate and never as a confirmed closing date.
            Read more in{" "}
            <Link href="/news/how-federal-health-recruitment-works-nigeria" className="font-semibold text-primary hover:underline">
              how federal health recruitment works
            </Link>{" "}
            and <Link href="/how-we-collect-jobs" className="font-semibold text-primary hover:underline">how we collect jobs</Link>.
          </p>
        </section>
      </main>
      <Footer />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </>
  );
}
