import { SITE_URL } from "@/lib/seo";
import { emailApiKey, postEmail } from "@/lib/email-provider";
import { renderCmsEmail } from "@/lib/cms-emails";
import type { StoredAlert } from "@/lib/alerts";
import {
  categoryPath,
  isCategoryEligible,
  isKnownDistrict,
  isKnownProfession,
} from "@/lib/categories";
import type { JobCardData } from "@/lib/job-store";
import { displayTitle } from "@/lib/display-title";
import { announcedSalaryLabel, contractBesideType, deadlineLabel, relativePublished } from "@/lib/job-display";
import { extractSchedule, specialtyFromTitle } from "@/lib/job-facts";
import { isPublicJob } from "@/lib/job-type";
import { inState } from "@/lib/locative";
import { LOCALE } from "@/lib/format";

export type SendEmailInput = {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  headers?: Record<string, string>;
  /** Campaign (alert_confirm, alert_active, alert_digest): sent as an email-provider tag. */
  campaign?: string;
};

export type SendEmailResult =
  | { ok: true; id: string }
  | { ok: false; error: string; status?: number };

/** Email ready to send (subject, HTML, plain text and headers). */
export type EmailContent = Omit<SendEmailInput, "to">;

function getResendKey() {
  return emailApiKey();
}

export function isEmailConfigured() {
  return Boolean(getResendKey());
}

export function getEmailFrom() {
  return (
    process.env.EMAIL_FROM?.trim() || "MedJobs Nigeria <alerts@medjobs.ng>"
  );
}

/** Email-provider tags accept only ASCII letters, numbers, _ and -. */
function tagValue(value: string) {
  return value.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 256);
}

export async function sendEmail(
  input: SendEmailInput,
): Promise<SendEmailResult> {
  const apiKey = getResendKey();
  if (!apiKey) {
    return { ok: false, error: "RESEND_API_KEY is missing." };
  }

  const response = await postEmail(apiKey, {
      from: getEmailFrom(),
      to: Array.isArray(input.to) ? input.to : [input.to],
      subject: input.subject,
      html: input.html,
      ...(input.text ? { text: input.text } : {}),
      ...(input.headers ? { headers: input.headers } : {}),
      tags: [
        { name: "site", value: tagValue(new URL(SITE_URL).hostname) },
        ...(input.campaign ? [{ name: "campaign", value: tagValue(input.campaign) }] : []),
      ],
    });

  const raw = await response.text();
  let data: { id?: string; message?: string } = {};
  try {
    data = JSON.parse(raw) as { id?: string; message?: string };
  } catch {
    // use the raw text as the error
  }

  if (!response.ok || !data.id) {
    return {
      ok: false,
      status: response.status,
      error: data.message || raw || `Resend HTTP ${response.status}`,
    };
  }

  return { ok: true, id: data.id };
}

// ---------------------------------------------------------------------------
// Link

type Campaign = "alert_confirm" | "alert_active" | "alert_digest";

/** Absolute URL with UTM parameters (to measure traffic coming from alerts in GA4). */
function trackedUrl(pathOrUrl: string, campaign: Campaign) {
  const url = new URL(pathOrUrl, SITE_URL);
  url.searchParams.set("utm_source", "medjobs");
  url.searchParams.set("utm_medium", "email");
  url.searchParams.set("utm_campaign", campaign);
  return url.toString();
}

function manageUrl(token: string) {
  return `${SITE_URL}/alerts/manage?token=${encodeURIComponent(token)}`;
}

function confirmUrl(token: string) {
  return `${SITE_URL}/alerts/confirm?token=${encodeURIComponent(token)}`;
}

function unsubscribeUrl(token: string) {
  return `${SITE_URL}/api/alerts/unsubscribe?token=${encodeURIComponent(token)}`;
}

/** One-click unsubscribe (RFC 8058), required by Gmail/Yahoo for bulk senders. */
function unsubscribeHeaders(token: string): Record<string, string> {
  return {
    "List-Unsubscribe": `<${unsubscribeUrl(token)}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

/**
 * Page listing the alert's jobs: the category landing page when one exists
 * (profession / state / combination), otherwise the filtered list.
 */
export function alertJobsPath(alert: StoredAlert, jobs: JobCardData[]) {
  const { profession, district, sector } = alert.filters;
  const p = profession && isKnownProfession(profession) ? profession : null;
  const d = district && isKnownDistrict(district) ? district : null;
  if (!sector && (p || d) && isCategoryEligible(jobs, p, d)) {
    return categoryPath(p, d);
  }
  const params = new URLSearchParams();
  if (district) params.set("state", district);
  if (profession) params.set("profession", profession);
  if (sector) params.set("sector", sector);
  const query = params.toString();
  return query ? `/jobs?${query}` : "/jobs";
}

// ---------------------------------------------------------------------------
// Testo

/** "nursing & midwifery jobs in Lagos State", "healthcare jobs in Nigeria (public sector)". */
export function alertSummary(alert: StoredAlert) {
  const { profession, district, sector } = alert.filters;
  // Acronyms stay upper case.
  const lowerProfession = profession
    ? /^[A-Z]{2,}$/.test(profession)
      ? profession
      : profession.toLowerCase()
    : "";
  const what = profession ? `${lowerProfession} jobs` : "healthcare jobs";
  const where = district ? inState(district) : "in Nigeria";
  const which = sector ? ` (${sector.toLowerCase()} sector)` : "";
  return `${what} ${where}${which}`;
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function countLabel(count: number, singular: string, plural: string) {
  return `${count.toLocaleString(LOCALE)} ${count === 1 ? singular : plural}`;
}

// ---------------------------------------------------------------------------
// Layout (tables + inline styles: what works in Gmail, Outlook and Apple Mail)

const C = {
  page: "#f1f5f9",
  card: "#ffffff",
  text: "#0f172a",
  muted: "#64748b",
  subtle: "#94a3b8",
  border: "#e2e8f0",
  primary: "#0f766e",
  primarySoft: "#e8f7f5",
};
// Social accounts (email footer and shortcut at the top). PNG icons in public/email/social-*.png
// (Gmail and Outlook do not show SVG). Add entries here once the accounts exist.
const SOCIAL: Array<{ name: string; icon: string; url: string }> = [
  { name: "Telegram", icon: "telegram", url: "https://t.me/+xu29nNlq7EwxMjQ0" },
  { name: "WhatsApp", icon: "whatsapp", url: "https://whatsapp.com/channel/0029VbFOAI2IN9is0Lsm3M0M" },
];
const SOCIAL_LABEL = "Follow us for new jobs every day";

function socialIcons(size: number, gap: number) {
  if (SOCIAL.length === 0) return "";
  return SOCIAL.map(
    (s) =>
      `<a href="${s.url}" style="display:inline-block;margin:0 ${gap}px;text-decoration:none;"><img src="${SITE_URL}/email/social-${s.icon}.png" width="${size}" height="${size}" alt="${s.name}" title="${s.name}" style="display:block;border:0;border-radius:${size / 2}px;"></a>`,
  ).join("");
}

const FONT =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

function button(href: string, label: string) {
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0 0;">
  <tr><td bgcolor="${C.primary}" style="border-radius:10px;">
    <a href="${href}" style="display:inline-block;padding:13px 22px;font-family:${FONT};font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px;">${escapeHtml(label)}</a>
  </td></tr>
</table>`;
}

function paragraph(html: string, extra = "") {
  return `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:${C.muted};${extra}">${html}</p>`;
}

function layout(input: {
  preheader: string;
  title: string;
  body: string;
  footer: string;
  campaign: Campaign;
}) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(input.title)}</title>
</head>
<body style="margin:0;padding:0;background:${C.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(input.preheader)}&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${C.page}" style="background:${C.page};">
  <tr><td align="center" style="padding:28px 12px;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;">
      <tr><td style="padding:0 8px 18px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
        <td valign="middle">
        <a href="${trackedUrl("/", input.campaign)}" style="text-decoration:none;font-family:${FONT};">
          <img src="${SITE_URL}/email/logo-mark.png" width="28" height="24" alt="" style="vertical-align:middle;border:0;">
          <span style="vertical-align:middle;font-size:18px;font-weight:800;letter-spacing:-0.3px;color:${C.text};">Med<span style="color:${C.primary};">Jobs</span></span>
        </a>
        </td>
        <td align="right" valign="middle" style="white-space:nowrap;">${socialIcons(20, 3)}</td>
        </tr></table>
      </td></tr>
      <tr><td bgcolor="${C.card}" style="background:${C.card};border:1px solid ${C.border};border-radius:16px;padding:28px 24px;font-family:${FONT};">
        <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;font-weight:800;color:${C.text};">${escapeHtml(input.title)}</h1>
        ${input.body}
      </td></tr>
      ${
        SOCIAL.length > 0
          ? `<tr><td align="center" style="padding:22px 8px 4px;font-family:${FONT};">
        <div style="margin:0 0 10px;font-size:13px;font-weight:600;color:${C.muted};">${SOCIAL_LABEL}</div>
        ${socialIcons(32, 5)}
      </td></tr>`
          : ""
      }
      <tr><td style="padding:20px 8px 0;font-family:${FONT};font-size:12px;line-height:1.6;color:${C.subtle};">
        ${input.footer}
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

function alertFooter(alert: StoredAlert) {
  return `You are receiving this email because you created a job alert for ${escapeHtml(alertSummary(alert))} on MedJobs Nigeria.<br>
<a href="${manageUrl(alert.token)}" style="color:${C.muted};text-decoration:underline;">Manage or cancel your alert</a>
&nbsp;·&nbsp;
<a href="${SITE_URL}" style="color:${C.muted};text-decoration:underline;">${escapeHtml(SITE_URL.replace(/^https?:\/\//, ""))}</a>`;
}

function textFooter(alert: StoredAlert) {
  return [
    "—",
    `You are receiving this email because you created a job alert for ${alertSummary(alert)} on MedJobs Nigeria.`,
    `Manage or cancel: ${manageUrl(alert.token)}`,
  ].join("\n");
}

// ---------------------------------------------------------------------------
// Job card

/** "Ikeja, Lagos"; without repeating the state or the country ("Lagos, Nigeria"). */
function jobPlace(job: JobCardData) {
  const city = (job.city || "").replace(/,\s*Nigeria$/i, "").trim();
  if (!city || city === job.district) return job.district || city;
  return city.includes(job.district) ? city : `${city}, ${job.district}`;
}

const SALARY_GREEN = { bg: "#ecfdf5", fg: "#047857", border: "#a7f3d0" };

type ChipTone = "primary" | "salary" | "plain";

function chipHtml(value: string, tone: ChipTone = "plain") {
  const base = "display:inline-block;margin:0 6px 6px 0;padding:3px 9px;border-radius:999px;font-size:12px;line-height:1.4;";
  if (tone === "primary") {
    return `<span style="${base}background:${C.primarySoft};font-weight:700;color:${C.primary};">${escapeHtml(value)}</span>`;
  }
  if (tone === "salary") {
    return `<span style="${base}background:${SALARY_GREEN.bg};border:1px solid ${SALARY_GREEN.border};font-weight:700;color:${SALARY_GREEN.fg};">${escapeHtml(value)}</span>`;
  }
  return `<span style="${base}border:1px solid ${C.border};color:${C.muted};">${escapeHtml(value)}</span>`;
}

/** Card presentation data: same as the site's JobCard (clean title, "Employer · Place · when", chips). */
function jobView(job: JobCardData) {
  const title = displayTitle(job.title, job);
  const contract = contractBesideType(job);
  const salary = announcedSalaryLabel(job.salary);
  const published = relativePublished(job.publishedAt);
  const deadline = deadlineLabel(job.expiresAt);
  const schedule = extractSchedule(`${job.title}\n${job.description}`, job.contract);
  const shift = schedule && /shift/i.test(schedule) ? "Shifts" : null;
  const specialty = specialtyFromTitle(job.title);
  const meta = [job.company, jobPlace(job), published].filter(Boolean) as string[];
  const chips: Array<[string, ChipTone]> = [];
  if (shift) chips.push([shift, "primary"]);
  else if (specialty) chips.push([specialty, "primary"]);
  chips.push([isPublicJob(job) ? "Public" : job.sector === "NGO & International" ? "NGO & International" : "Private", "plain"]);
  if (contract) chips.push([contract, "plain"]);
  if (deadline) chips.push([deadline, "plain"]);
  if (salary) chips.push([salary, "salary"]);
  return { title, meta, chips, salary };
}

function jobCard(job: JobCardData, campaign: Campaign) {
  const href = trackedUrl(`/jobs/${job.slug}`, campaign);
  const view = jobView(job);
  const chips = view.chips.map(([value, tone]) => chipHtml(value, tone)).join("");
  return `<tr><td style="padding:0 0 12px;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid ${C.border};border-radius:12px;">
    <tr><td style="padding:16px 16px 12px;font-family:${FONT};">
      <a href="${href}" style="font-size:16px;line-height:1.35;font-weight:700;color:${C.text};text-decoration:none;">${escapeHtml(view.title)}</a>
      <div style="margin:4px 0 10px;font-size:14px;line-height:1.5;color:${C.muted};">${escapeHtml(view.meta.join(" · "))}</div>
      ${chips ? `<div style="margin:0 0 6px;">${chips}</div>` : ""}
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:6px 0 0;"><tr><td bgcolor="${C.primary}" style="border-radius:8px;">
        <a href="${href}" style="display:inline-block;padding:9px 18px;font-family:${FONT};font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:8px;">View job</a>
      </td></tr></table>
    </td></tr>
  </table>
</td></tr>`;
}

function jobList(jobs: JobCardData[], campaign: Campaign) {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:8px 0 0;">
${jobs.map((job) => jobCard(job, campaign)).join("\n")}
</table>`;
}

function jobText(job: JobCardData, campaign: Campaign) {
  const view = jobView(job);
  const meta = [...view.meta, ...view.chips.map(([value]) => value)].join(" · ");
  return `• ${view.title}\n  ${meta}\n  ${trackedUrl(`/jobs/${job.slug}`, campaign)}`;
}

// ---------------------------------------------------------------------------
// Emails

/** Two <tr> rows (label + value) of the details table in the confirmation email. */
function detailRow([label, value]: [string, string]) {
  return `  <tr><td style="padding:12px 16px 0;font-family:${FONT};font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:${C.primary};">${escapeHtml(label)}</td></tr>
  <tr><td style="padding:2px 16px 12px;font-family:${FONT};font-size:15px;line-height:1.5;color:${C.text};">${escapeHtml(value)}</td></tr>`;
}

/** Confirmation request (double opt-in). `matchingCount` = jobs currently open for the filter. */
export function alertConfirmEmail(
  alert: StoredAlert,
  matchingCount: number,
): EmailContent {
  const summary = alertSummary(alert);
  const rows: Array<[string, string]> = [
    ["Your alert", capitalize(summary)],
    ["Frequency", "At most 2 emails a day (morning and evening), only when there are new jobs"],
  ];
  if (matchingCount > 0) {
    rows.push([
      "Right now",
      `${countLabel(matchingCount, "open job", "open jobs")} for this alert`,
    ]);
  }
  const details = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:6px 0 0;background:${C.primarySoft};border-radius:12px;">
${rows
  .map(detailRow)
  .join("\n")}
</table>`;

  const base: EmailContent = {
    campaign: "alert_confirm",
    subject: `Confirm your job alert: ${summary}`,
    html: layout({
      campaign: "alert_confirm",
      preheader:
        "One click to start receiving new jobs by email.",
      title: "Just one more step",
      body: `${paragraph("Confirm your email address to activate the alert. Until you confirm, we send nothing.")}
${details}
${button(confirmUrl(alert.token), "Confirm alert")}
${paragraph("If you did not request this alert, please ignore this email.", "margin:20px 0 0;font-size:13px;")}`,
      footer: `You received this email because someone requested a job alert with this address on <a href="${SITE_URL}" style="color:${C.muted};">${escapeHtml(SITE_URL.replace(/^https?:\/\//, ""))}</a>.`,
    }),
    text: [
      "Please confirm your job alert on MedJobs Nigeria",
      "",
      ...rows.map(([label, value]) => `${label}: ${value}`),
      "",
      `Confirm: ${confirmUrl(alert.token)}`,
      "",
      "If you did not request this alert, please ignore this email.",
    ].join("\n"),
  };
  // CMS template (CMS_EMAILS=1): only replaces {{var}}; without CMS or with an invalid template the code template is used.
  const matchRow = matchingCount > 0 ? rows[rows.length - 1] : null;
  const cms = renderCmsEmail("confirm", () => ({
    alert_summary: summary,
    alert_summary_capitalized: capitalize(summary),
    confirm_url: confirmUrl(alert.token),
    matching_row_html: matchRow ? `\n${detailRow(matchRow)}` : "",
    matching_row_text: matchRow ? `\n${matchRow[0]}: ${matchRow[1]}` : "",
  }));
  return cms ? { ...base, ...cms } : base;
}

/** Alert confirmed: already includes the most recent jobs for the filter (immediate value). */
export function alertConfirmedEmail(
  alert: StoredAlert,
  matching: JobCardData[],
  allJobs: JobCardData[],
): EmailContent {
  const summary = alertSummary(alert);
  const latest = matching.slice(0, 5);
  const listHref = trackedUrl(alertJobsPath(alert, allJobs), "alert_active");
  const intro =
    latest.length > 0
      ? `You will receive new ${summary} by email, in the morning and at the end of the day, only when there are new jobs. To get you started, here are the most recent:`
      : `You will receive new ${summary} by email, in the morning and at the end of the day, whenever there are new jobs.`;

  const confirmedPreheader =
    matching.length > 0
      ? `There ${matching.length === 1 ? "is" : "are"} already ${countLabel(matching.length, "job", "jobs")} for you: see the most recent.`
      : "We will let you know when new jobs appear.";
  const ctaLabel =
    matching.length > 0 ? `View ${countLabel(matching.length, "job", "jobs")}` : "View healthcare jobs";

  const base: EmailContent = {
    campaign: "alert_active",
    subject: `Job alert active: ${summary}`,
    html: layout({
      campaign: "alert_active",
      preheader: confirmedPreheader,
      title: "Your job alert is active",
      body: `${paragraph(escapeHtml(intro))}
${latest.length > 0 ? jobList(latest, "alert_active") : ""}
${button(listHref, ctaLabel)}`,
      footer: alertFooter(alert),
    }),
    text: [
      "Your MedJobs Nigeria job alert is active",
      "",
      intro,
      ...(latest.length > 0
        ? ["", ...latest.map((job) => jobText(job, "alert_active"))]
        : []),
      "",
      `View all: ${listHref}`,
      "",
      textFooter(alert),
    ].join("\n"),
    headers: unsubscribeHeaders(alert.token),
  };
  const cms = renderCmsEmail("confirmed", () => ({
    alert_summary: summary,
    intro,
    preheader: confirmedPreheader,
    jobs_html: latest.length > 0 ? jobList(latest, "alert_active") : "",
    jobs_text: latest.length > 0 ? `\n\n${latest.map((job) => jobText(job, "alert_active")).join("\n")}` : "",
    cta_label: ctaLabel,
    list_url: listHref,
    manage_url: manageUrl(alert.token),
  }));
  return cms ? { ...base, ...cms } : base;
}

/** Daily digest. `jobs` = jobs to show; `totalNew` = all the new ones (may be larger). */
export function newJobsDigestEmail(
  alert: StoredAlert,
  jobs: JobCardData[],
  totalNew: number,
  allJobs: JobCardData[],
): EmailContent {
  const summary = alertSummary(alert);
  const listHref = trackedUrl(alertJobsPath(alert, allJobs), "alert_digest");
  const companies = [...new Set(jobs.map((job) => job.company))];
  const preheader =
    companies.length > 2
      ? `${companies.slice(0, 2).join(", ")} and other employers are hiring.`
      : `${companies.join(" and ")} ${companies.length === 1 ? "is" : "are"} hiring.`;
  const subject =
    totalNew === 1
      ? `New job: ${jobs[0].title} - ${jobs[0].company}`
      : `${totalNew} new ${summary}`;
  const more = totalNew - jobs.length;
  const moreLabel = countLabel(more, "new job", "new jobs");
  const headline = totalNew === 1 ? "1 new job for you" : `${totalNew} new jobs for you`;

  const base: EmailContent = {
    campaign: "alert_digest",
    subject,
    html: layout({
      campaign: "alert_digest",
      preheader,
      title: headline,
      body: `${paragraph(`${escapeHtml(capitalize(summary))}, posted since our last email.`)}
${jobList(jobs, "alert_digest")}
${more > 0 ? paragraph(`<a href="${listHref}" style="color:${C.primary};font-weight:700;text-decoration:none;">+ ${moreLabel} →</a>`, "margin:4px 0 0;") : ""}
${button(listHref, "View all jobs for this alert")}`,
      footer: alertFooter(alert),
    }),
    text: [
      `${totalNew === 1 ? "1 new job" : `${totalNew} new jobs`} - ${summary}`,
      "",
      ...jobs.map((job) => jobText(job, "alert_digest")),
      ...(more > 0 ? ["", `+ ${moreLabel}`] : []),
      "",
      `View all: ${listHref}`,
      "",
      textFooter(alert),
    ].join("\n"),
    headers: unsubscribeHeaders(alert.token),
  };
  const cms = renderCmsEmail("digest", () => ({
    subject_line: subject,
    preheader,
    headline,
    count_headline: totalNew === 1 ? "1 new job" : `${totalNew} new jobs`,
    alert_summary: summary,
    alert_summary_capitalized: capitalize(summary),
    jobs_html: jobList(jobs, "alert_digest"),
    jobs_text: jobs.map((job) => jobText(job, "alert_digest")).join("\n"),
    more_html:
      more > 0
        ? paragraph(`<a href="${listHref}" style="color:${C.primary};font-weight:700;text-decoration:none;">+ ${moreLabel} →</a>`, "margin:4px 0 0;")
        : "",
    more_text: more > 0 ? `\n\n+ ${moreLabel}` : "",
    list_url: listHref,
    manage_url: manageUrl(alert.token),
  }));
  return cms ? { ...base, ...cms } : base;
}
