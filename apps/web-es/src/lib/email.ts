import { renderCmsEmail } from "@/lib/cms-emails";
import { emailApiKey, postEmail } from "@/lib/email-provider";
import { SITE_URL } from "@/lib/seo";
import type { StoredAlert } from "@/lib/alerts";
import {
  categoryPath,
  isCategoryEligible,
  isKnownDistrict,
  isKnownProfession,
} from "@/lib/categories";
import type { JobCardData } from "@/lib/job-store";
import { compactBandoTitle, displayTitle } from "@/lib/display-title";
import { announcedSalaryLabel, companyDisplay, contractBesideType, deadlineLabel, relativePublished } from "@/lib/job-display";
import { extractSchedule, specialtyFromTitle } from "@/lib/job-facts";
import { classifyJob, isPublicJob, JOB_TYPE_LABEL } from "@/lib/job-type";
import { enLugar } from "@/lib/es-locative";

export type SendEmailInput = {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  headers?: Record<string, string>;
  /** Campaña (alerta_confirmacao, alerta_ativo, alerta_diario…): va como tag de Resend. */
  campaign?: string;
};

export type SendEmailResult =
  | { ok: true; id: string }
  | { ok: false; error: string; status?: number };

/** Email listo para enviar (asunto, HTML, texto plano y cabeceras). */
export type EmailContent = Omit<SendEmailInput, "to">;

function getResendKey() {
  return emailApiKey();
}

export function isEmailConfigured() {
  return Boolean(getResendKey());
}

export function getEmailFrom() {
  return (
    process.env.EMAIL_FROM?.trim() || "Empleo Salud <alertas@empleosalud.com.mx>"
  );
}

/** Las tags de Resend solo aceptan letras ASCII, números, _ y -. */
function tagValue(value: string) {
  return value.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 256);
}

export async function sendEmail(
  input: SendEmailInput,
): Promise<SendEmailResult> {
  const apiKey = getResendKey();
  if (!apiKey) {
    return { ok: false, error: "Falta RESEND_API_KEY." };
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
    // keep raw text as error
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
// Enlaces

type Campaign = "alerta_confirmacao" | "alerta_ativo" | "alerta_diario" | "articulo_semana";

/** URL absoluta con UTM (para medir en GA4 el tráfico que llega de las alertas). */
function trackedUrl(pathOrUrl: string, campaign: Campaign) {
  const url = new URL(pathOrUrl, SITE_URL);
  url.searchParams.set("utm_source", "empleosalud");
  url.searchParams.set("utm_medium", "email");
  url.searchParams.set("utm_campaign", campaign);
  return url.toString();
}

function manageUrl(token: string) {
  return `${SITE_URL}/alertas/gestionar?token=${encodeURIComponent(token)}`;
}

function confirmUrl(token: string) {
  return `${SITE_URL}/alertas/confirmar?token=${encodeURIComponent(token)}`;
}

function unsubscribeUrl(token: string) {
  return `${SITE_URL}/api/alerts/unsubscribe?token=${encodeURIComponent(token)}`;
}

/** Baja en un clic (RFC 8058), exigida por Gmail/Yahoo a quien envía en volumen. */
function unsubscribeHeaders(token: string): Record<string, string> {
  return {
    "List-Unsubscribe": `<${unsubscribeUrl(token)}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

/**
 * Página con las vacantes de la alerta: la landing de categoría cuando existe
 * (profesión / estado / combo), si no el listado filtrado.
 */
export function alertJobsPath(alert: StoredAlert, jobs: JobCardData[]) {
  const { profession, district, sector } = alert.filters;
  const p = profession && isKnownProfession(profession) ? profession : null;
  const d = district && isKnownDistrict(district) ? district : null;
  if (!sector && (p || d) && isCategoryEligible(jobs, p, d)) {
    return categoryPath(p, d);
  }
  const params = new URLSearchParams();
  if (district) params.set("estado", district);
  if (profession) params.set("profesion", profession);
  if (sector) params.set("sector", sector);
  const query = params.toString();
  return query ? `/empleo?${query}` : "/empleo";
}

// ---------------------------------------------------------------------------
// Texto

/** "vacantes de enfermería en Jalisco", "vacantes sanitarias en México (sector público)". */
export function alertSummary(alert: StoredAlert) {
  const { profession, district, sector } = alert.filters;
  const what = profession
    ? `vacantes de ${profession.toLowerCase()}`
    : "vacantes sanitarias";
  const where = district ? enLugar(district) : "en México";
  const which = sector ? ` (sector ${sector.toLowerCase()})` : "";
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
  return `${count.toLocaleString("es-MX")} ${count === 1 ? singular : plural}`;
}

// ---------------------------------------------------------------------------
// Layout (tablas + estilos inline: lo que funciona en Gmail, Outlook y Apple Mail)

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
// Redes sociais do mercado (rodapé dos emails e atalho no topo). Ícones PNG em public/email/social-*.png
// (o Gmail e o Outlook não mostram SVG). Acrescentar aqui quando uma conta nova existir.
const SOCIAL = [
  { name: "Telegram", icon: "telegram", url: "https://t.me/empleosaludmx" },
  { name: "WhatsApp", icon: "whatsapp", url: "https://whatsapp.com/channel/0029VbEiOl65PO0uLu6pwj29" },
  { name: "Instagram", icon: "instagram", url: "" },
  { name: "Facebook", icon: "facebook", url: "" },
];
// 15/12/2026: só o Telegram do México por agora; as outras redes aparecem quando tiverem URL.
const SOCIAL_ACTIVE = SOCIAL.filter((s) => s.url);
const SOCIAL_LABEL = SOCIAL_ACTIVE.length ? "Síguenos y recibe vacantes cada día" : "";

function socialIcons(size: number, gap: number) {
  return SOCIAL_ACTIVE.map(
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
<html lang="es">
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
          <span style="vertical-align:middle;font-size:18px;font-weight:800;letter-spacing:-0.3px;color:${C.text};">Empleo<span style="color:${C.primary};">Salud</span></span>
        </a>
        </td>
        <td align="right" valign="middle" style="white-space:nowrap;">${socialIcons(20, 3)}</td>
        </tr></table>
      </td></tr>
      <tr><td bgcolor="${C.card}" style="background:${C.card};border:1px solid ${C.border};border-radius:16px;padding:28px 24px;font-family:${FONT};">
        <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;font-weight:800;color:${C.text};">${escapeHtml(input.title)}</h1>
        ${input.body}
      </td></tr>
      <tr><td align="center" style="padding:22px 8px 4px;font-family:${FONT};">
        <div style="margin:0 0 10px;font-size:13px;font-weight:600;color:${C.muted};">${SOCIAL_LABEL}</div>
        ${socialIcons(32, 5)}
      </td></tr>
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
  return `Recibes este email porque creaste una alerta de ${escapeHtml(alertSummary(alert))} en Empleo Salud.<br>
<a href="${manageUrl(alert.token)}" style="color:${C.muted};text-decoration:underline;">Gestionar o cancelar la alerta</a>
&nbsp;·&nbsp;
<a href="${SITE_URL}/privacidad" style="color:${C.muted};text-decoration:underline;">Aviso de privacidad</a>
&nbsp;·&nbsp;
<a href="${SITE_URL}" style="color:${C.muted};text-decoration:underline;">empleosalud.com.mx</a>`;
}

function textFooter(alert: StoredAlert) {
  return [
    "—",
    `Recibes este email porque creaste una alerta de ${alertSummary(alert)} en Empleo Salud.`,
    `Gestionar o cancelar: ${manageUrl(alert.token)}`,
    `Aviso de privacidad: ${SITE_URL}/privacidad`,
  ].join("\n");
}

// ---------------------------------------------------------------------------
// Tarjeta de vacante

/** "Zapopan, Jalisco"; sin repetir el estado ni el país. */
function jobPlace(job: JobCardData) {
  const city = (job.city || "").replace(/,\s*Espa[nñ]a$/i, "").trim();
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

/** Dados de apresentação do cartão: os mesmos do JobCard do site (título limpo, «Entidade · Cidade · quando», etiquetas). */
function jobView(job: JobCardData) {
  const type = classifyJob(job);
  const isBando = type !== "oferta";
  const cleaned = displayTitle(job.title, job);
  const compact = isBando ? compactBandoTitle(cleaned) : { title: cleaned, posts: null };
  const contract = contractBesideType(job);
  const salary = announcedSalaryLabel(job.salary);
  const published = relativePublished(job.publishedAt);
  const deadline = deadlineLabel(job.expiresAt);
  const schedule = isBando ? null : extractSchedule(`${job.title}\n${job.description}`, job.contract);
  const shift = (schedule && /turno/i.test(schedule) ? "Turnos" : null);
  const specialty = specialtyFromTitle(job.title);
  const meta = [companyDisplay(job.company).label, jobPlace(job), published].filter(Boolean) as string[];
  const chips: Array<[string, ChipTone]> = [];
  if (shift) chips.push([shift, "primary"]);
  else if (specialty) chips.push([specialty, "primary"]);
  chips.push([isPublicJob(job) ? "Público" : job.sector === "Concertado" ? "Concertado" : "Privado", "plain"]);
  if (isBando) chips.push([JOB_TYPE_LABEL[type], "plain"]);
  if (compact.posts) chips.push([compact.posts === 1 ? "1 plaza" : `${compact.posts} plazas`, "plain"]);
  if (contract) chips.push([contract, "plain"]);
  if (deadline) chips.push([deadline, "plain"]);
  if (salary) chips.push([salary, "salary"]);
  return { title: compact.title, meta, chips, salary };
}

function jobCard(job: JobCardData, campaign: Campaign) {
  const href = trackedUrl(`/empleo/${job.slug}`, campaign);
  const view = jobView(job);
  const chips = view.chips.map(([value, tone]) => chipHtml(value, tone)).join("");
  return `<tr><td style="padding:0 0 12px;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid ${C.border};border-radius:12px;">
    <tr><td style="padding:16px 16px 12px;font-family:${FONT};">
      <a href="${href}" style="font-size:16px;line-height:1.35;font-weight:700;color:${C.text};text-decoration:none;">${escapeHtml(view.title)}</a>
      <div style="margin:4px 0 10px;font-size:14px;line-height:1.5;color:${C.muted};">${escapeHtml(view.meta.join(" · "))}</div>
      ${chips ? `<div style="margin:0 0 6px;">${chips}</div>` : ""}
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:6px 0 0;"><tr><td bgcolor="${C.primary}" style="border-radius:8px;">
        <a href="${href}" style="display:inline-block;padding:9px 18px;font-family:${FONT};font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:8px;">Ver vacante</a>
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
  return `• ${view.title}\n  ${meta}\n  ${trackedUrl(`/empleo/${job.slug}`, campaign)}`;
}

// ---------------------------------------------------------------------------
// Emails

/** Dos filas <tr> (etiqueta + valor) de la tabla de detalles del email de confirmación. */
function detailRow([label, value]: [string, string]) {
  return `  <tr><td style="padding:12px 16px 0;font-family:${FONT};font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:${C.primary};">${escapeHtml(label)}</td></tr>
  <tr><td style="padding:2px 16px 12px;font-family:${FONT};font-size:15px;line-height:1.5;color:${C.text};">${escapeHtml(value)}</td></tr>`;
}

/** Petición de confirmación (double opt-in). `matchingCount` = vacantes activas hoy para el filtro. */
export function alertConfirmEmail(
  alert: StoredAlert,
  matchingCount: number,
): EmailContent {
  const summary = alertSummary(alert);
  const rows: Array<[string, string]> = [
    ["Tu alerta", capitalize(summary)],
    ["Frecuencia", "Como máximo 2 emails al día (mañana y tarde) — solo cuando hay vacantes nuevas"],
  ];
  if (matchingCount > 0) {
    rows.push([
      "Ahora mismo",
      `${countLabel(matchingCount, "vacante activa", "vacantes activas")} para esta alerta`,
    ]);
  }
  const details = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:6px 0 0;background:${C.primarySoft};border-radius:12px;">
${rows
  .map(detailRow)
  .join("\n")}
</table>`;

  const base: EmailContent = {
    campaign: "alerta_confirmacao",
    subject: `Confirma tu alerta: ${summary}`,
    html: layout({
      campaign: "alerta_confirmacao",
      preheader:
        "Un clic para empezar a recibir las vacantes nuevas por email.",
      title: "Solo falta confirmar",
      body: `${paragraph("Confirma tu email para activar la alerta. Sin confirmación no enviamos nada.")}
${details}
${button(confirmUrl(alert.token), "Confirmar alerta")}
${paragraph("Si no has sido tú quien ha pedido esta alerta, ignora este email.", "margin:20px 0 0;font-size:13px;")}`,
      footer: `Has recibido este email porque alguien pidió una alerta de vacantes con esta dirección en <a href="${SITE_URL}" style="color:${C.muted};">empleosalud.com.mx</a>. <a href="${SITE_URL}/privacidad" style="color:${C.muted};">Aviso de privacidad</a>.`,
    }),
    text: [
      "Solo falta confirmar tu alerta de Empleo Salud",
      "",
      ...rows.map(([label, value]) => `${label}: ${value}`),
      "",
      `Confirmar: ${confirmUrl(alert.token)}`,
      "",
      "Si no has sido tú quien ha pedido esta alerta, ignora este email.",
    ].join("\n"),
  };
  // Plantilla del CMS (CMS_EMAILS=1): solo sustituye {{var}}; sin CMS o con plantilla inválida queda la del código.
  const matchRow = matchingCount > 0 ? rows[rows.length - 1] : null;
  const cms = renderCmsEmail("confirm", () => ({
    alert_summary: summary,
    alert_summary_capitalized: capitalize(summary),
    confirm_url: confirmUrl(alert.token),
    matching_row_html: matchRow ? `\n${detailRow(matchRow)}` : "",
    matching_row_text: matchRow ? `\n${matchRow[0]}: ${matchRow[1]}` : "",
    matching_count_label: matchRow ? matchRow[1].replace(/ para esta alerta$/, "") : "",
  }));
  return cms ? { ...base, ...cms } : base;
}

/** Alerta confirmada: ya lleva las vacantes más recientes del filtro (valor inmediato). */
export function alertConfirmedEmail(
  alert: StoredAlert,
  matching: JobCardData[],
  allJobs: JobCardData[],
): EmailContent {
  const summary = alertSummary(alert);
  const latest = matching.slice(0, 5);
  const listHref = trackedUrl(alertJobsPath(alert, allJobs), "alerta_ativo");
  const intro =
    latest.length > 0
      ? `Recibirás las nuevas ${summary} por email, por la mañana y al final del día — solo cuando haya vacantes nuevas. Para empezar ya, estas son las más recientes:`
      : `Recibirás las nuevas ${summary} por email, por la mañana y al final del día, cada vez que haya vacantes nuevas.`;

  const confirmedPreheader =
    matching.length > 0
      ? `Ya hay ${countLabel(matching.length, "vacante", "vacantes")} para ti: mira las más recientes.`
      : "Te avisaremos cuando aparezcan vacantes nuevas.";
  const ctaLabel =
    matching.length > 0 ? `Ver ${countLabel(matching.length, "vacante", "vacantes")}` : "Ver vacantes sanitarias";

  const base: EmailContent = {
    campaign: "alerta_ativo",
    subject: `Alerta activa: ${summary}`,
    html: layout({
      campaign: "alerta_ativo",
      preheader: confirmedPreheader,
      title: "Tu alerta está activa",
      body: `${paragraph(escapeHtml(intro))}
${latest.length > 0 ? jobList(latest, "alerta_ativo") : ""}
${button(listHref, ctaLabel)}`,
      footer: alertFooter(alert),
    }),
    text: [
      "Tu alerta de Empleo Salud está activa",
      "",
      intro,
      ...(latest.length > 0
        ? ["", ...latest.map((job) => jobText(job, "alerta_ativo"))]
        : []),
      "",
      `Ver todas: ${listHref}`,
      "",
      textFooter(alert),
    ].join("\n"),
    headers: unsubscribeHeaders(alert.token),
  };
  const cms = renderCmsEmail("confirmed", () => ({
    alert_summary: summary,
    intro,
    preheader: confirmedPreheader,
    jobs_html: latest.length > 0 ? jobList(latest, "alerta_ativo") : "",
    jobs_text: latest.length > 0 ? `\n\n${latest.map((job) => jobText(job, "alerta_ativo")).join("\n")}` : "",
    cta_label: ctaLabel,
    list_url: listHref,
    manage_url: manageUrl(alert.token),
  }));
  return cms ? { ...base, ...cms } : base;
}

/** Resumen diario. `jobs` = vacantes a mostrar; `totalNew` = todas las nuevas (puede ser mayor). */
/** Artigo da semana no resumo do fim do dia de terça (08/12): só o publicado nessa semana (ver alert-digest.ts). */
export type DigestArticle = { title: string; description: string; path: string };

function articleBlock(article: DigestArticle) {
  const href = trackedUrl(article.path, "articulo_semana");
  const text = article.description.length > 200 ? `${article.description.slice(0, 197).trimEnd()}…` : article.description;
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:4px 0 18px;">
  <tr><td bgcolor="${C.primarySoft}" style="padding:16px 18px;border-radius:12px;font-family:${FONT};">
    <p style="margin:0 0 6px;font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:${C.primary};">Artículo de la semana</p>
    <p style="margin:0 0 6px;font-size:16px;line-height:1.4;font-weight:800;"><a href="${href}" style="color:${C.text};text-decoration:none;">${escapeHtml(article.title)}</a></p>
    <p style="margin:0 0 8px;font-size:14px;line-height:1.55;color:${C.muted};">${escapeHtml(text)}</p>
    <a href="${href}" style="font-size:14px;font-weight:700;color:${C.primary};text-decoration:none;">Leer el artículo →</a>
  </td></tr>
</table>`;
}

function articleText(article: DigestArticle) {
  return `Artículo de la semana: ${article.title}\n${trackedUrl(article.path, "articulo_semana")}\n\n`;
}

export function newJobsDigestEmail(
  alert: StoredAlert,
  jobs: JobCardData[],
  totalNew: number,
  allJobs: JobCardData[],
  article: DigestArticle | null = null,
): EmailContent {
  const summary = alertSummary(alert);
  const listHref = trackedUrl(alertJobsPath(alert, allJobs), "alerta_diario");
  const companies = [...new Set(jobs.map((job) => job.company))];
  const preheader =
    companies.length > 2
      ? `${companies.slice(0, 2).join(", ")} y otras entidades están contratando.`
      : `${companies.join(" y ")} ${companies.length === 1 ? "está contratando" : "están contratando"}.`;
  const subject =
    totalNew === 1
      ? `Nueva vacante: ${jobs[0].title} — ${jobs[0].company}`
      : `${totalNew} nuevas ${summary}`;
  const more = totalNew - jobs.length;
  const moreLabel = countLabel(more, "vacante nueva", "vacantes nuevas");

  const headline = totalNew === 1 ? "1 vacante nueva para ti" : `${totalNew} vacantes nuevas para ti`;
  const moreHtml =
    more > 0
      ? paragraph(`<a href="${listHref}" style="color:${C.primary};font-weight:700;text-decoration:none;">+ ${moreLabel} más →</a>`, "margin:4px 0 0;")
      : "";
  // O artigo vai no topo, antes da 1.ª vaga: entra no início de `jobs_html`/`jobs_text`, que todos os modelos do CMS têm.
  const jobsHtml = (article ? articleBlock(article) : "") + jobList(jobs, "alerta_diario");
  const jobsText = (article ? articleText(article) : "") + jobs.map((job) => jobText(job, "alerta_diario")).join("\n");

  const base: EmailContent = {
    campaign: "alerta_diario",
    subject,
    html: layout({
      campaign: "alerta_diario",
      preheader,
      title: headline,
      body: `${paragraph(`${escapeHtml(capitalize(summary))}, publicadas desde el último email.`)}
${jobsHtml}
${moreHtml}
${button(listHref, "Ver todas las vacantes de esta alerta")}`,
      footer: alertFooter(alert),
    }),
    text: [
      `${totalNew === 1 ? "1 vacante nueva" : `${totalNew} vacantes nuevas`} — ${summary}`,
      "",
      jobsText,
      ...(more > 0 ? ["", `+ ${moreLabel} más`] : []),
      "",
      `Ver todas: ${listHref}`,
      "",
      textFooter(alert),
    ].join("\n"),
    headers: unsubscribeHeaders(alert.token),
  };
  const cms = renderCmsEmail("digest", () => ({
    subject_line: subject,
    preheader,
    headline,
    count_headline: totalNew === 1 ? "1 vacante nueva" : `${totalNew} vacantes nuevas`,
    alert_summary: summary,
    alert_summary_capitalized: capitalize(summary),
    jobs_html: jobsHtml,
    jobs_text: jobsText,
    more_html: moreHtml,
    more_text: more > 0 ? `\n\n+ ${moreLabel} más` : "",
    more_label: moreLabel,
    list_url: listHref,
    manage_url: manageUrl(alert.token),
  }));
  return cms ? { ...base, ...cms } : base;
}
