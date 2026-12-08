import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  alertMatchesJob,
  listActiveAlerts,
  type StoredAlert,
} from "@/lib/alerts";
import {
  alertConfirmEmail,
  alertConfirmedEmail,
  newJobsDigestEmail,
  sendEmail,
} from "@/lib/email";
import { effectiveSince, weeklySentEmails } from "@/lib/alert-digest-rules";
import { listJobCards, type JobCardData } from "@/lib/job-store";

/** Confirmation email, with the number of jobs currently open for the filter. */
export async function buildAlertConfirmEmail(alert: StoredAlert) {
  const jobs = await listJobCards();
  const matching = jobs.filter((job) => alertMatchesJob(alert, job)).length;
  return alertConfirmEmail(alert, matching);
}

/** Alert-activated email, already listing the most recent jobs for the filter. */
export async function buildAlertConfirmedEmail(alert: StoredAlert) {
  const jobs = await listJobCards();
  const matching = jobs.filter((job) => alertMatchesJob(alert, job));
  return alertConfirmedEmail(alert, matching, jobs);
}

type AlertState = {
  lastDigestAt: string | null;
  /** Local day (YYYY-MM-DD) of the last morning digest: at most one per morning. */
  lastDigestDay?: string | null;
  /** Local day of the last evening digest: at most one per evening. */
  lastEveningDigestDay?: string | null;
  deliveries: Record<string, string[]>;
  /**
   * Addresses that skipped the evening digest (they already got the weekly one): date from which
   * jobs count in the next morning's digest. Cleared once that digest is sent (or there are no jobs).
   */
  carryOver?: Record<string, string>;
};

const DAY_MS = 24 * 60 * 60 * 1000;
/** Jobs older than this at the source are not included (e.g. a new source with history). */
const MAX_SOURCE_AGE_DAYS = 14;
/** After a long pause, never look back further than this. */
const MAX_LOOKBACK_DAYS = 3;
/** The email provider accepts 2 requests per second by default. */
const SEND_INTERVAL_MS = 600;

function dataDir() {
  return process.env.DATA_DIR ?? path.join(process.cwd(), "data");
}

function statePath() {
  return path.join(dataDir(), "alert-state.json");
}

async function readState(): Promise<AlertState> {
  try {
    return JSON.parse(await readFile(statePath(), "utf8")) as AlertState;
  } catch {
    return { lastDigestAt: null, deliveries: {} };
  }
}

async function writeState(state: AlertState) {
  await mkdir(dataDir(), { recursive: true });
  await writeFile(statePath(), JSON.stringify(state, null, 2), { mode: 0o600 });
}

function jobKey(job: JobCardData) {
  return job.slug;
}

/**
 * The digest is triggered at the end of every scraper run (every 6 h) but only sends in two
 * windows (local time): in the morning, on the first run between DIGEST_START_HOUR and
 * DIGEST_END_HOUR (6-14), and at the end of the day, on the first run between
 * DIGEST_EVENING_START_HOUR and DIGEST_EVENING_END_HOUR (17-23). Each digest only contains
 * jobs added since the previous one and each subscriber gets it only if there are new jobs
 * for their alert: so at most 2 emails a day.
 */
function digestClock(now: Date) {
  const timeZone = process.env.DIGEST_TIMEZONE?.trim() || "Africa/Lagos";
  const startHour = Number(process.env.DIGEST_START_HOUR ?? 6);
  const endHour = Number(process.env.DIGEST_END_HOUR ?? 14);
  const eveningStartHour = Number(process.env.DIGEST_EVENING_START_HOUR ?? 17);
  const eveningEndHour = Number(process.env.DIGEST_EVENING_END_HOUR ?? 23);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    timeZone,
    day: `${part("year")}-${part("month")}-${part("day")}`,
    hour: Number(part("hour")),
    startHour: Number.isFinite(startHour) ? startHour : 6,
    endHour: Number.isFinite(endHour) ? endHour : 14,
    eveningStartHour: Number.isFinite(eveningStartHour) ? eveningStartHour : 17,
    eveningEndHour: Number.isFinite(eveningEndHour) ? eveningEndHour : 23,
  };
}

/**
 * Single file shared by all the health sites (written by scrapers/tools/weekly_digest.py, keys pt|br|es|ng);
 * every app reads it from this path, not from its own DATA_DIR. Missing/invalid = {} (nobody skipped).
 */
const WEEKLY_DIGEST_MARKET = "ng";
const WEEKLY_DIGEST_STATE_PATH =
  process.env.WEEKLY_DIGEST_STATE_PATH?.trim() || "/var/www/vagasaude/data/weekly-digest-state.json";

async function readWeeklyDigestState(): Promise<unknown> {
  try {
    return JSON.parse(await readFile(WEEKLY_DIGEST_STATE_PATH, "utf8"));
  } catch {
    return {};
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function sendNewJobsDigest(limit = 10) {
  const now = new Date();
  const clock = digestClock(now);
  const [alerts, jobs, state] = await Promise.all([
    listActiveAlerts(),
    listJobCards(),
    readState(),
  ]);
  const base = { subscribers: alerts.length, jobs: 0, sent: 0, failed: 0 };

  const morning = clock.hour >= clock.startHour && clock.hour < clock.endHour;
  const evening =
    !morning && clock.hour >= clock.eveningStartHour && clock.hour < clock.eveningEndHour;
  if (!morning && !evening) {
    return { ok: true, ...base, skipped: "outside the digest windows (morning / evening)" };
  }
  if (morning && state.lastDigestDay === clock.day) {
    return { ok: true, ...base, skipped: "morning digest already sent" };
  }
  if (evening && state.lastEveningDigestDay === clock.day) {
    return { ok: true, ...base, skipped: "evening digest already sent" };
  }

  const nowMs = now.getTime();
  const lastDigest = state.lastDigestAt ? Date.parse(state.lastDigestAt) : NaN;
  const since = Math.max(
    Number.isNaN(lastDigest) ? nowMs - DAY_MS : lastDigest,
    nowMs - MAX_LOOKBACK_DAYS * DAY_MS,
  );
  const floor = nowMs - MAX_LOOKBACK_DAYS * DAY_MS;
  const oldestPublished = nowMs - MAX_SOURCE_AGE_DAYS * DAY_MS;
  const carryIn = state.carryOver ?? {};
  const carryOver = { ...carryIn };
  // End of day: anyone who got today's weekly digest is skipped (1 email a day per address).
  const weeklyToday = evening
    ? weeklySentEmails(
        await readWeeklyDigestState(),
        WEEKLY_DIGEST_MARKET,
        alerts,
        clock.day,
        clock.timeZone,
      )
    : new Set<string>();
  // Job window: the oldest of the normal one and the carryOver dates; each address filters by its own.
  const windowStart = Math.min(
    since,
    ...alerts.map((alert) => effectiveSince(since, carryIn, alert.email, floor)),
  );

  // "New" = added to the site since the previous digest. The source date is not enough:
  // many report only the day (00:00) and those jobs would always be left out.
  const freshJobs = jobs.filter((job) => {
    const seen = Date.parse(job.firstSeenAt ?? job.publishedAt);
    const published = Date.parse(job.publishedAt);
    return (
      !Number.isNaN(seen) &&
      seen >= windowStart &&
      (Number.isNaN(published) || published >= oldestPublished)
    );
  });

  let sent = 0;
  let failed = 0;
  let skippedWeekly = 0;

  for (const alert of alerts) {
    if (weeklyToday.has(alert.email.toLowerCase())) {
      // Not sent and not marked as delivered: the jobs go into the next morning's digest.
      carryOver[alert.email] = new Date(
        Math.min(since, Date.parse(carryOver[alert.email] ?? "") || since),
      ).toISOString();
      skippedWeekly += 1;
      continue;
    }
    const alertSince = effectiveSince(since, carryIn, alert.email, floor);
    const already = new Set(state.deliveries[alert.email] || []);
    const matching = freshJobs.filter(
      (job) =>
        Date.parse(job.firstSeenAt ?? job.publishedAt) >= alertSince &&
        alertMatchesJob(alert, job) &&
        !already.has(jobKey(job)),
    );
    if (matching.length === 0) {
      if (morning) delete carryOver[alert.email];
      continue;
    }

    const email = newJobsDigestEmail(
      alert,
      matching.slice(0, limit),
      matching.length,
      jobs,
    );
    let result = await sendEmail({ to: alert.email, ...email });
    if (!result.ok && result.status === 429) {
      await sleep(2000);
      result = await sendEmail({ to: alert.email, ...email });
    }
    await sleep(SEND_INTERVAL_MS);

    if (result.ok) {
      sent += 1;
      const next = [...already, ...matching.map(jobKey)];
      state.deliveries[alert.email] = next.slice(-300);
      delete carryOver[alert.email];
    } else {
      failed += 1;
      console.error(`[alert-digest] failed for ${alert.id}: ${result.error}`);
    }
  }

  // If everything failed (e.g. email provider unreachable), do not advance: the next run retries.
  if (failed === 0 || sent > 0) {
    state.lastDigestAt = now.toISOString();
    if (Object.keys(carryOver).length > 0) state.carryOver = carryOver;
    else delete state.carryOver;
    if (morning) state.lastDigestDay = clock.day;
    else state.lastEveningDigestDay = clock.day;
    await writeState(state);
  }

  return {
    ok: failed === 0,
    ...base,
    slot: morning ? "morning" : "evening",
    jobs: freshJobs.length,
    sent,
    failed,
    skippedWeekly,
  };
}
