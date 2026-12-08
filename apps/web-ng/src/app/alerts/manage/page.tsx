import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { getAlertByToken } from "@/lib/alerts";
import { alertsEnabled } from "@/lib/feature-flags";
import { ManageAlertClient } from "./manage-alert-client";

export const metadata: Metadata = {
  title: "Manage job alert",
  robots: { index: false, follow: false },
};

type Props = {
  searchParams: Promise<{ token?: string }>;
};

export default async function ManageAlertPage({ searchParams }: Props) {
  const { token } = await searchParams;

  if (!alertsEnabled()) {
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

  return (
    <>
      <Header />
      <main className="page-container min-h-[70vh] py-14">
        <section className="mx-auto max-w-xl content-card p-6 sm:p-8">
          <h1 className="text-2xl font-extrabold tracking-[-0.04em]">
            Manage job alert
          </h1>
          <ManageBody token={token} />
        </section>
      </main>
      <Footer />
    </>
  );
}

async function ManageBody({ token }: { token?: string }) {
  if (!token) {
    return (
      <p className="mt-3 text-sm leading-6 text-muted">
        The token is missing. Use the link in your email or{" "}
        <Link className="font-bold text-primary" href="/alerts">
          create a new job alert
        </Link>
        .
      </p>
    );
  }

  const alert = await getAlertByToken(token);
  if (!alert) {
    return (
      <p className="mt-3 text-sm leading-6 text-muted">
        We could not find this subscription.{" "}
        <Link className="font-bold text-primary" href="/alerts">
          Create a job alert
        </Link>
      </p>
    );
  }

  return (
    <div className="mt-6">
      <ManageAlertClient
        token={token}
        email={alert.email}
        status={alert.status}
        filters={alert.filters}
      />
    </div>
  );
}
