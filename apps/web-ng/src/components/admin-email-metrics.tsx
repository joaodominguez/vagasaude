import {
  summarizeCampaigns,
  type CampaignRow,
  type EmailEventLine,
  type RecipientActivity,
} from "@/lib/email-events";
import type { DayStats } from "@/lib/site-stats";

/** Kept for call-site compatibility: the admin UI is English only. */
export type MetricsLang = string;

const t = {
  locale: "en-NG",
  campaigns: "Emails by campaign",
  none: "No email events yet (the email provider webhook fills this in).",
  last7: "Last 7 days",
  last30: "Last 30 days",
  cols: ["Campaign", "Sent", "Delivered", "Opens", "Clicks", "Bounces", "Complaints"],
  note: "Opens and clicks are shown as a % of delivered emails and count distinct emails. Opens are estimates (some email clients hide them for privacy).",
  events: "Internal events (last 7 days)",
  eventsNone: "No events recorded.",
  eventCol: "Event",
  total: "Total",
  lastEmail: "Last email",
  opened: "opened",
  notOpened: "not opened",
  clicked: "clicked",
  notClicked: "no click",
  in: "in",
};

function pct(part: number, whole: number) {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : "–";
}

function CampaignTable({ rows }: { rows: CampaignRow[] }) {
  if (rows.length === 0) return <p className="px-5 py-4 text-sm text-muted">{t.none}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="text-xs text-muted">
            {t.cols.map((c, i) => (
              <th key={c} className={`px-5 py-2 font-semibold ${i ? "text-right" : ""}`}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r) => (
            <tr key={r.campaign}>
              <td className="px-5 py-2 font-semibold">{r.campaign}</td>
              <td className="px-5 py-2 text-right">{r.sent}</td>
              <td className="px-5 py-2 text-right">{r.delivered}</td>
              <td className="px-5 py-2 text-right">
                {r.opened} ({pct(r.opened, r.delivered)})
              </td>
              <td className="px-5 py-2 text-right">
                {r.clicked} ({pct(r.clicked, r.delivered)})
              </td>
              <td className="px-5 py-2 text-right">{r.bounced}</td>
              <td className="px-5 py-2 text-right">{r.complained}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function CampaignPanel({
  events,
}: {
  events: EmailEventLine[];
  lang?: MetricsLang;
}) {
  return (
    <section className="content-card mt-6 overflow-hidden">
      <h2 className="px-5 pt-4 text-lg font-extrabold tracking-[-0.03em]">{t.campaigns}</h2>
      <p className="px-5 pt-3 text-xs font-semibold uppercase tracking-wide text-muted">{t.last7}</p>
      <CampaignTable rows={summarizeCampaigns(events, 7)} />
      <p className="px-5 pt-3 text-xs font-semibold uppercase tracking-wide text-muted">{t.last30}</p>
      <CampaignTable rows={summarizeCampaigns(events, 30)} />
      <p className="px-5 pb-4 pt-2 text-xs text-muted">{t.note}</p>
    </section>
  );
}

export function EventsPanel({
  days,
}: {
  days: Array<{ date: string; stats: Pick<DayStats, "events"> }>;
  lang?: MetricsLang;
}) {
  const names = [
    ...new Set(days.flatMap((d) => Object.keys(d.stats.events ?? {}))),
  ].sort((a, b) => a.localeCompare(b));
  return (
    <section className="content-card mt-6 overflow-hidden">
      <h2 className="px-5 pt-4 text-lg font-extrabold tracking-[-0.03em]">{t.events}</h2>
      {names.length === 0 ? (
        <p className="px-5 py-4 text-sm text-muted">{t.eventsNone}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs text-muted">
                <th className="px-5 py-2 font-semibold">{t.eventCol}</th>
                {days.map((d) => (
                  <th key={d.date} className="px-3 py-2 text-right font-semibold">
                    {d.date.slice(5)}
                  </th>
                ))}
                <th className="px-5 py-2 text-right font-semibold">{t.total}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {names.map((name) => {
                const counts = days.map((d) => d.stats.events?.[name] ?? 0);
                return (
                  <tr key={name}>
                    <td className="px-5 py-2 font-semibold">{name}</td>
                    {counts.map((c, i) => (
                      <td key={i} className="px-3 py-2 text-right">
                        {c || "–"}
                      </td>
                    ))}
                    <td className="px-5 py-2 text-right font-semibold">
                      {counts.reduce((a, b) => a + b, 0)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function RecipientLine({
  activity,
}: {
  activity: RecipientActivity | undefined;
  lang?: MetricsLang;
}) {
  if (!activity) return null;
  const fmt = (iso: string) => new Date(iso).toLocaleString(t.locale);
  return (
    <p className="mt-1 text-xs text-muted">
      {t.lastEmail}: {activity.campaign || "–"} · {fmt(activity.lastSentAt)} ·{" "}
      {activity.openedAt ? `${t.opened} (${fmt(activity.openedAt)})` : t.notOpened} ·{" "}
      {activity.clickedAt
        ? `${t.clicked} (${fmt(activity.clickedAt)}${activity.clickedLink ? `, ${activity.clickedLink}` : ""})`
        : t.notClicked}
    </p>
  );
}
