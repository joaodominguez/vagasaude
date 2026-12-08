import type { Metadata } from "next";
import { TrackOnMount } from "@/components/track-on-mount";
import Link from "@/components/site-link";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { confirmAlert, getAlertByToken } from "@/lib/alerts";
import { buildAlertConfirmedEmail } from "@/lib/alert-digest";
import { isEmailConfigured, sendEmail } from "@/lib/email";
import { alertsEnabled } from "@/lib/feature-flags";

export const metadata: Metadata = {
  title: "Confirm job alert",
  robots: { index: false, follow: false },
};

type Props = {
  searchParams: Promise<{ token?: string }>;
};

export default async function ConfirmAlertPage({ searchParams }: Props) {
  const { token } = await searchParams;

  if (!alertsEnabled()) return <AlertsComingSoon />;

  return (
    <>
      <Header />
      <main className="page-container min-h-[70vh] py-14">
        <section className="mx-auto max-w-xl content-card p-6 sm:p-8">
          <ConfirmBody token={token} />
        </section>
      </main>
      <Footer />
    </>
  );
}

function AlertsComingSoon() {
  return (
    <>
      <Header />
      <main className="page-container min-h-[70vh] py-14">
        <section className="mx-auto max-w-xl content-card p-6 sm:p-8">
          <h1 className="text-2xl font-extrabold tracking-[-0.04em]">Job alerts are coming soon</h1>
          <p className="mt-3 text-sm leading-6 text-muted">
            Email job alerts are not available yet. In the meantime you can browse the latest jobs or read our guides.
          </p>
          <p className="mt-6 flex flex-wrap gap-4 text-sm">
            <Link className="font-bold text-primary" href="/jobs">
              Browse jobs
            </Link>
            <Link className="font-bold text-primary" href="/news">
              Read our guides
            </Link>
          </p>
        </section>
      </main>
      <Footer />
    </>
  );
}

async function ConfirmBody({ token }: { token?: string }) {
  if (!token) {
    return (
      <>
        <h1 className="text-2xl font-extrabold tracking-[-0.04em]">Invalid link</h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          The confirmation token is missing. Use the link in your email.
        </p>
        <p className="mt-6">
          <Link className="font-bold text-primary" href="/alerts">
            Create a job alert
          </Link>
        </p>
      </>
    );
  }

  const existing = await getAlertByToken(token);
  if (!existing) {
    return (
      <>
        <h1 className="text-2xl font-extrabold tracking-[-0.04em]">
          Invalid or expired link
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          We could not find this subscription. Create a new job alert.
        </p>
        <p className="mt-6">
          <Link className="font-bold text-primary" href="/alerts">
            Create a job alert
          </Link>
        </p>
      </>
    );
  }

  if (existing.status === "unsubscribed") {
    return (
      <>
        <h1 className="text-2xl font-extrabold tracking-[-0.04em]">
          Subscription cancelled
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          This subscription has been cancelled. You can create a new alert whenever you like.
        </p>
        <p className="mt-6">
          <Link className="font-bold text-primary" href="/alerts">
            Create a job alert
          </Link>
        </p>
      </>
    );
  }

  if (existing.status === "active") {
    return (
      <>
        <h1 className="text-2xl font-extrabold tracking-[-0.04em]">Already confirmed</h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          The alert for <strong>{existing.email}</strong> is already active.
        </p>
        <p className="mt-6">
          <Link
            className="font-bold text-primary"
            href={`/alerts/manage?token=${encodeURIComponent(token)}`}
          >
            Manage preferences
          </Link>
        </p>
      </>
    );
  }

  const alert = await confirmAlert(token);
  if (!alert || alert.status !== "active") {
    return (
      <>
        <h1 className="text-2xl font-extrabold tracking-[-0.04em]">
          Could not confirm
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          Please try again or create a new alert.
        </p>
        <p className="mt-6">
          <Link className="font-bold text-primary" href="/alerts">
            Create a job alert
          </Link>
        </p>
      </>
    );
  }

  if (isEmailConfigured()) {
    await sendEmail({
      to: alert.email,
      ...(await buildAlertConfirmedEmail(alert)),
    }).catch(() => null);
  }

  return (
    <>
      <TrackOnMount event="alert_confirm" />
      <h1 className="text-2xl font-extrabold tracking-[-0.04em]">Alert confirmed</h1>
      <p className="mt-3 text-sm leading-6 text-muted">
        The subscription for <strong>{alert.email}</strong> is active. We will send you
        new jobs that match your preferences.
      </p>
      <p className="mt-6 flex flex-wrap gap-4 text-sm">
        <Link
          className="font-bold text-primary"
          href={`/alerts/manage?token=${encodeURIComponent(alert.token)}`}
        >
          Manage preferences
        </Link>
        <Link className="font-bold text-primary" href="/jobs">
          Browse jobs
        </Link>
      </p>
    </>
  );
}
