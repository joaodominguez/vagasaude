import type { Metadata } from "next";
import { BellRing, CheckCircle2, MailCheck, ShieldCheck } from "lucide-react";
import { AlertForm } from "@/components/alert-form";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import Link from "@/components/site-link";
import { alertsEnabled } from "@/lib/feature-flags";
import { SITE_NAME } from "@/lib/seo";

const ENABLED_DESCRIPTION =
  "Get new healthcare jobs in Nigeria by email when they match your interests.";

export function generateMetadata(): Metadata {
  if (!alertsEnabled()) {
    return {
      title: "Job alerts are coming soon",
      description: `Email job alerts are not available yet on ${SITE_NAME}.`,
      alternates: { canonical: "/alerts" },
      robots: { index: false, follow: false },
    };
  }
  return {
    title: "Create a job alert",
    description: ENABLED_DESCRIPTION,
    alternates: { canonical: "/alerts" },
    openGraph: {
      title: `Create a job alert | ${SITE_NAME}`,
      description: ENABLED_DESCRIPTION,
      url: "/alerts",
      type: "website",
    },
  };
}

export default function AlertsPage() {
  if (!alertsEnabled()) {
    return (
      <>
        <Header />
        <main className="page-container flex min-h-[65vh] flex-col items-center justify-center py-16 text-center">
          <span className="eyebrow">
            <BellRing size={15} />
            Job alerts
          </span>
          <h1 className="mt-5 text-4xl font-extrabold tracking-[-0.05em]">
            Job alerts are coming soon
          </h1>
          <p className="mt-3 max-w-md text-muted">
            We are preparing email alerts for new healthcare jobs. They are not available yet. In the meantime, you can
            browse the latest jobs or read our guides.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href="/jobs" className="button button-primary">
              Browse jobs
            </Link>
            <Link href="/news" className="button button-secondary">
              Read our guides
            </Link>
          </div>
        </main>
        <Footer />
      </>
    );
  }
  return (
    <>
      <Header />
      <main className="page-container grid min-h-[72vh] items-center gap-10 py-14 lg:grid-cols-[1fr_26rem] lg:py-20">
        <section>
          <span className="eyebrow">
            <BellRing size={15} />
            Free job alerts
          </span>
          <h1 className="mt-5 max-w-2xl text-4xl font-extrabold leading-tight tracking-[-0.055em] sm:text-5xl">
            Don&apos;t miss your next opportunity.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-muted sm:text-lg">
            Tell us where to write and get new healthcare jobs as soon as they are published.
          </p>

          <div className="mt-9 grid gap-4 sm:grid-cols-3">
            {[
              [MailCheck, "Straight to your inbox", "No need to visit several websites."],
              [CheckCircle2, "Relevant jobs", "Only healthcare opportunities."],
              [ShieldCheck, "Full control", "Cancel whenever you like."],
            ].map(([Icon, title, copy]) => {
              const ItemIcon = Icon as typeof MailCheck;
              return (
                <div key={title as string} className="feature-card">
                  <ItemIcon size={21} className="text-primary" />
                  <h2 className="mt-3 text-sm font-extrabold">{title as string}</h2>
                  <p className="mt-1 text-xs leading-5 text-muted">
                    {copy as string}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <aside className="content-card p-6 shadow-[var(--shadow)] sm:p-8">
          <span className="feature-icon">
            <BellRing size={23} />
          </span>
          <h2 className="mt-5 text-2xl font-extrabold tracking-[-0.04em]">
            Create my alert
          </h2>
          <p className="mt-2 mb-6 text-sm leading-6 text-muted">
            Choose a state, profession or sector (all optional) and confirm your email to switch it on. You can change
            or cancel it at any time.
          </p>
          <AlertForm />
        </aside>
      </main>
      <Footer />
    </>
  );
}
