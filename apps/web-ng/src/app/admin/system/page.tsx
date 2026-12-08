import { getJobStats } from "@/lib/job-store";
import { SITE_URL } from "@/lib/seo";
import { LOCALE, TIME_ZONE } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AdminSystemPage() {
  const stats = await getJobStats();
  const rows = [
    ["Site", SITE_URL],
    ["Environment", process.env.NODE_ENV || "production"],
    ["DATA_DIR", process.env.DATA_DIR || "(default)"],
    ["GA4", process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || "(not configured)"],
    [
      "AdSense",
      process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || "(not configured)",
    ],
    ["Email provider (RESEND_API_KEY)", process.env.RESEND_API_KEY ? "Configured" : "Not configured"],
    [
      "Last import",
      stats.updatedAt
        ? new Date(stats.updatedAt).toLocaleString(LOCALE, { timeZone: TIME_ZONE })
        : "—",
    ],
    ["Total jobs", String(stats.total)],
    ["Published", String(stats.published)],
    ["Pending review", String(stats.pendingReview)],
    ["Expired", String(stats.expired)],
  ];

  return (
    <main className="p-5 sm:p-8 lg:p-10">
      <div className="mx-auto max-w-6xl">
        <header>
          <p className="section-kicker">Operations</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em]">
            System
          </h1>
          <p className="mt-1 text-sm text-muted">
            Configuration and infrastructure status.
          </p>
        </header>

        <section className="content-card mt-8 overflow-hidden">
          <dl className="divide-y divide-border">
            {rows.map(([label, value]) => (
              <div
                key={label}
                className="grid gap-1 px-5 py-4 sm:grid-cols-[12rem_1fr] sm:items-center"
              >
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="break-all text-sm font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </main>
  );
}
