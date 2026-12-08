/**
 * Pure rules of the alert digest (no I/O and no "@/" aliases, testable with node:test).
 *
 * Approved rule: at most 1 email per day per address. The Sunday weekly digest
 * (scrapers/tools/weekly_digest.py) writes ONE file shared by the sites,
 * /var/www/vagasaude/data/weekly-digest-state.json:
 *   {"pt": {"<alertId>": {"date": "YYYY-MM-DD", "sentAt": "2026-11-22T19:42:31+00:00", "resendId": "..."}}, "ng": {...}}
 * NOTE: `date` is the day in the writer's own time zone, which can differ from the app's. So "sent today"
 * compares `sentAt` converted to the digest time zone of the app (the same as `clock.day`), and only
 * falls back to `date` if `sentAt` is missing/invalid.
 * Anyone who already received the weekly digest today does not get the end-of-day digest; the jobs wait for
 * the next morning (`carryOver` in the state: address -> date from which jobs count in that digest).
 */

export type AlertRef = { id: string; email: string };

/** Local day (YYYY-MM-DD) of an ISO instant in the given time zone; "" if invalid. */
export function localDay(iso: unknown, timeZone: string): string {
  const ms = typeof iso === "string" ? Date.parse(iso) : NaN;
  if (Number.isNaN(ms)) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(ms));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/**
 * Addresses (lower case) whose weekly digest was sent on local day `day` (time zone `timeZone`) in this market
 * (`market` = key of the file: pt|br|es|ng). Missing/invalid file = nobody skipped.
 */
export function weeklySentEmails(
  raw: unknown,
  market: string,
  alerts: AlertRef[],
  day: string,
  timeZone: string,
): Set<string> {
  const out = new Set<string>();
  const site = (raw as Record<string, unknown> | null | undefined)?.[market];
  if (!site || typeof site !== "object") return out;
  const entries = site as Record<string, { date?: unknown; sentAt?: unknown } | null>;
  for (const alert of alerts) {
    const entry = entries[alert.id];
    if (!entry || typeof entry !== "object") continue;
    const sentDay = localDay(entry.sentAt, timeZone) || (typeof entry.date === "string" ? entry.date : "");
    if (sentDay === day) out.add(alert.email.toLowerCase());
  }
  return out;
}

/** Start of the job window for an address: the older of the normal window and the `carryOver`. */
export function effectiveSince(
  sinceMs: number,
  carryOver: Record<string, string> | undefined,
  email: string,
  floorMs: number,
): number {
  const carried = Date.parse(carryOver?.[email] ?? "");
  if (Number.isNaN(carried)) return sinceMs;
  return Math.max(Math.min(sinceMs, carried), floorMs);
}
