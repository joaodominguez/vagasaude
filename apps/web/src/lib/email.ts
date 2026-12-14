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
import { emLocal } from "@/lib/pt-locative";
import { publicCompanyName } from "@/lib/anonymous-company";

export type SendEmailInput = {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  headers?: Record<string, string>;
  /** Campanha (alerta_confirmacao, alerta_ativo, alerta_diario…): vai como tag Resend para o webhook. */
  campaign?: string;
};

export type SendEmailResult =
  | { ok: true; id: string }
  | { ok: false; error: string; status?: number };

/** Email pronto a enviar (assunto, HTML, texto simples e cabeçalhos). */
export type EmailContent = Omit<SendEmailInput, "to">;

function getResendKey() {
  return emailApiKey();
}

export function isEmailConfigured() {
  return Boolean(getResendKey());
}

export function getEmailFrom() {
  return (
    process.env.EMAIL_FROM?.trim() || "VagaSaúde <alertas@vagasaude.pt>"
  );
}

/** Tags da Resend só aceitam letras ASCII, números, _ e -. */
function tagValue(value: string) {
  return value.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 256);
}

export async function sendEmail(
  input: SendEmailInput,
): Promise<SendEmailResult> {
  const apiKey = getResendKey();
  if (!apiKey) {
    return { ok: false, error: "RESEND_API_KEY em falta." };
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
// Ligações

type Campaign = "alerta_confirmacao" | "alerta_ativo" | "alerta_diario" | "artigo_semana";

/** URL absoluto com UTM (para medir no GA4 o tráfego que vem dos alertas). */
function trackedUrl(pathOrUrl: string, campaign: Campaign) {
  const url = new URL(pathOrUrl, SITE_URL);
  url.searchParams.set("utm_source", "vagasaude");
  url.searchParams.set("utm_medium", "email");
  url.searchParams.set("utm_campaign", campaign);
  return url.toString();
}

function manageUrl(token: string) {
  return `${SITE_URL}/alertas/gerir?token=${encodeURIComponent(token)}`;
}

function confirmUrl(token: string) {
  return `${SITE_URL}/alertas/confirmar?token=${encodeURIComponent(token)}`;
}

function unsubscribeUrl(token: string) {
  return `${SITE_URL}/api/alerts/unsubscribe?token=${encodeURIComponent(token)}`;
}

/** Cancelamento num clique (RFC 8058), exigido pela Gmail/Yahoo a quem envia em volume. */
function unsubscribeHeaders(token: string): Record<string, string> {
  return {
    "List-Unsubscribe": `<${unsubscribeUrl(token)}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

/**
 * Página com as vagas do alerta: a landing de categoria quando existe
 * (profissão / distrito / combo), senão a listagem filtrada.
 */
export function alertJobsPath(alert: StoredAlert, jobs: JobCardData[]) {
  const { profession, district, sector } = alert.filters;
  const p = profession && isKnownProfession(profession) ? profession : null;
  const d = district && isKnownDistrict(district) ? district : null;
  if (!sector && (p || d) && isCategoryEligible(jobs, p, d)) {
    return categoryPath(p, d);
  }
  const params = new URLSearchParams();
  if (district) params.set("distrito", district);
  if (profession) params.set("profissao", profession);
  if (sector) params.set("setor", sector);
  const query = params.toString();
  return query ? `/vagas?${query}` : "/vagas";
}

// ---------------------------------------------------------------------------
// Texto

/** "vagas de enfermagem no Porto", "vagas de saúde em Portugal (setor público)". */
export function alertSummary(alert: StoredAlert) {
  const { profession, district, sector } = alert.filters;
  const what = profession
    ? `vagas de ${profession.toLowerCase()}`
    : "vagas de saúde";
  const where = district ? emLocal(district) : "em Portugal";
  const which = sector ? ` (setor ${sector.toLowerCase()})` : "";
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
  return `${count.toLocaleString("pt-PT")} ${count === 1 ? singular : plural}`;
}

// ---------------------------------------------------------------------------
// Layout (tabelas + estilos inline: o que funciona em Gmail, Outlook e Apple Mail)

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
  { name: "Telegram", icon: "telegram", url: "https://t.me/vagasaudept" },
  { name: "WhatsApp", icon: "whatsapp", url: "https://whatsapp.com/channel/0029VbDxb8A5PO0v9AeTbE32" },
  { name: "Instagram", icon: "instagram", url: "https://www.instagram.com/vagasaudept" },
  { name: "Facebook", icon: "facebook", url: "https://www.facebook.com/vagasaudept" },
];
const SOCIAL_LABEL = "Siga o VagaSaúde e receba vagas todos os dias";

function socialIcons(size: number, gap: number) {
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
<html lang="pt">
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
          <span style="vertical-align:middle;font-size:18px;font-weight:800;letter-spacing:-0.3px;color:${C.text};">Vaga<span style="color:${C.primary};">Saúde</span></span>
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
  return `Recebes este email porque criaste um alerta de ${escapeHtml(alertSummary(alert))} no VagaSaúde.<br>
<a href="${manageUrl(alert.token)}" style="color:${C.muted};text-decoration:underline;">Gerir ou cancelar alerta</a>
&nbsp;·&nbsp;
<a href="${SITE_URL}" style="color:${C.muted};text-decoration:underline;">vagasaude.pt</a>`;
}

function textFooter(alert: StoredAlert) {
  return [
    "—",
    `Recebes este email porque criaste um alerta de ${alertSummary(alert)} no VagaSaúde.`,
    `Gerir ou cancelar: ${manageUrl(alert.token)}`,
  ].join("\n");
}

// ---------------------------------------------------------------------------
// Cartão de vaga

/** "Matosinhos, Porto"; sem repetir o distrito nem o país ("Porto, Portugal"). */
function jobPlace(job: JobCardData) {
  const city = (job.city || "").replace(/,\s*Portugal$/i, "").trim();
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
  const specialty = specialtyFromTitle(displayTitle(job.title, job));
  const meta = [companyDisplay(job.company).label, jobPlace(job), published].filter(Boolean) as string[];
  const chips: Array<[string, ChipTone]> = [];
  if (shift) chips.push([shift, "primary"]);
  else if (specialty) chips.push([specialty, "primary"]);
  chips.push([isPublicJob(job) ? "Público" : job.sector === "IPSS" ? "Social (IPSS)" : "Privado", "plain"]);
  if (isBando) chips.push([JOB_TYPE_LABEL[type], "plain"]);
  if (compact.posts) chips.push([compact.posts === 1 ? "1 vaga" : `${compact.posts} vagas`, "plain"]);
  if (contract && contract.length <= 30) chips.push([contract, "plain"]);
  if (deadline) chips.push([deadline, "plain"]);
  if (salary) chips.push([salary, "salary"]);
  return { title: compact.title, meta, chips, salary };
}

function jobCard(job: JobCardData, campaign: Campaign) {
  const href = trackedUrl(`/vagas/${job.slug}`, campaign);
  const view = jobView(job);
  const chips = view.chips.map(([value, tone]) => chipHtml(value, tone)).join("");
  return `<tr><td style="padding:0 0 12px;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid ${C.border};border-radius:12px;">
    <tr><td style="padding:16px 16px 12px;font-family:${FONT};">
      <a href="${href}" style="font-size:16px;line-height:1.35;font-weight:700;color:${C.text};text-decoration:none;">${escapeHtml(view.title)}</a>
      <div style="margin:4px 0 10px;font-size:14px;line-height:1.5;color:${C.muted};">${escapeHtml(view.meta.join(" · "))}</div>
      ${chips ? `<div style="margin:0 0 6px;">${chips}</div>` : ""}
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:6px 0 0;"><tr><td bgcolor="${C.primary}" style="border-radius:8px;">
        <a href="${href}" style="display:inline-block;padding:9px 18px;font-family:${FONT};font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:8px;">Ver vaga</a>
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
  return `• ${view.title}\n  ${meta}\n  ${trackedUrl(`/vagas/${job.slug}`, campaign)}`;
}

// ---------------------------------------------------------------------------
// Emails

/** Duas linhas <tr> (rótulo + valor) da tabela de detalhes do email de confirmação. */
function detailRow([label, value]: [string, string]) {
  return `  <tr><td style="padding:12px 16px 0;font-family:${FONT};font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:${C.primary};">${escapeHtml(label)}</td></tr>
  <tr><td style="padding:2px 16px 12px;font-family:${FONT};font-size:15px;line-height:1.5;color:${C.text};">${escapeHtml(value)}</td></tr>`;
}

/** Pedido de confirmação (double opt-in). `matchingCount` = vagas ativas hoje para o filtro. */
export function alertConfirmEmail(
  alert: StoredAlert,
  matchingCount: number,
): EmailContent {
  const summary = alertSummary(alert);
  const rows: Array<[string, string]> = [
    ["O teu alerta", capitalize(summary)],
    ["Frequência", "No máximo 2 emails por dia (manhã e fim do dia) — só quando há vagas novas"],
  ];
  if (matchingCount > 0) {
    rows.push([
      "Neste momento",
      `${countLabel(matchingCount, "vaga ativa", "vagas ativas")} para este alerta`,
    ]);
  }
  const details = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:6px 0 0;background:${C.primarySoft};border-radius:12px;">
${rows.map(detailRow).join("\n")}
</table>`;

  const base: EmailContent = {
    campaign: "alerta_confirmacao",
    subject: `Confirma o teu alerta: ${summary}`,
    html: layout({
      campaign: "alerta_confirmacao",
      preheader:
        "Um clique para começares a receber as vagas novas por email.",
      title: "Falta só confirmar",
      body: `${paragraph("Confirma o teu email para activarmos o alerta. Sem confirmação não enviamos nada.")}
${details}
${button(confirmUrl(alert.token), "Confirmar alerta")}
${paragraph("Se não foste tu que pediste este alerta, ignora este email.", "margin:20px 0 0;font-size:13px;")}`,
      footer: `Recebeste este email porque alguém pediu um alerta de vagas com este endereço em <a href="${SITE_URL}" style="color:${C.muted};">vagasaude.pt</a>.`,
    }),
    text: [
      "Falta só confirmar o teu alerta VagaSaúde",
      "",
      ...rows.map(([label, value]) => `${label}: ${value}`),
      "",
      `Confirmar: ${confirmUrl(alert.token)}`,
      "",
      "Se não foste tu que pediste este alerta, ignora este email.",
    ].join("\n"),
  };
  // Modelo do CMS (CMS_EMAILS=1): só substitui {{var}}; sem CMS ou com modelo inválido fica o do código.
  const matchRow = matchingCount > 0 ? rows[rows.length - 1] : null;
  const cms = renderCmsEmail("confirm", () => ({
    alert_summary: summary,
    alert_summary_capitalized: capitalize(summary),
    confirm_url: confirmUrl(alert.token),
    matching_row_html: matchRow ? `\n${detailRow(matchRow)}` : "",
    matching_row_text: matchRow ? `\n${matchRow[0]}: ${matchRow[1]}` : "",
    matching_count_label: matchRow ? matchRow[1].replace(/ para este alerta$/, "") : "",
  }));
  return cms ? { ...base, ...cms } : base;
}

/** Alerta confirmado: já leva as vagas mais recentes do filtro (valor imediato). */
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
      ? `Vais receber as novas ${summary} por email, de manhã e ao fim do dia — só quando houver vagas novas. Para começares já, estas são as mais recentes:`
      : `Vais receber as novas ${summary} por email, de manhã e ao fim do dia, sempre que houver vagas novas.`;

  const confirmedPreheader =
    matching.length > 0
      ? `Já há ${countLabel(matching.length, "vaga", "vagas")} para ti — vê as mais recentes.`
      : "Vamos avisar-te quando surgirem vagas novas.";
  const ctaLabel =
    matching.length > 0 ? `Ver as ${countLabel(matching.length, "vaga", "vagas")}` : "Ver vagas de saúde";

  const base: EmailContent = {
    campaign: "alerta_ativo",
    subject: `Alerta ativo: ${summary}`,
    html: layout({
      campaign: "alerta_ativo",
      preheader: confirmedPreheader,
      title: "O teu alerta está ativo",
      body: `${paragraph(escapeHtml(intro))}
${latest.length > 0 ? jobList(latest, "alerta_ativo") : ""}
${button(listHref, ctaLabel)}`,
      footer: alertFooter(alert),
    }),
    text: [
      "O teu alerta VagaSaúde está ativo",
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

/** Resumo diário. `jobs` = vagas a mostrar; `totalNew` = todas as novas (pode ser maior). */
/** Artigo da semana no resumo do fim do dia de terça (08/12): só o publicado nessa semana (ver alert-digest.ts). */
export type DigestArticle = { title: string; description: string; path: string };

function articleBlock(article: DigestArticle) {
  const href = trackedUrl(article.path, "artigo_semana");
  const text = article.description.length > 200 ? `${article.description.slice(0, 197).trimEnd()}…` : article.description;
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:4px 0 18px;">
  <tr><td bgcolor="${C.primarySoft}" style="padding:16px 18px;border-radius:12px;font-family:${FONT};">
    <p style="margin:0 0 6px;font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:${C.primary};">Artigo da semana</p>
    <p style="margin:0 0 6px;font-size:16px;line-height:1.4;font-weight:800;"><a href="${href}" style="color:${C.text};text-decoration:none;">${escapeHtml(article.title)}</a></p>
    <p style="margin:0 0 8px;font-size:14px;line-height:1.55;color:${C.muted};">${escapeHtml(text)}</p>
    <a href="${href}" style="font-size:14px;font-weight:700;color:${C.primary};text-decoration:none;">Ler o artigo →</a>
  </td></tr>
</table>`;
}

function articleText(article: DigestArticle) {
  return `Artigo da semana: ${article.title}\n${trackedUrl(article.path, "artigo_semana")}\n\n`;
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
  const companies = [...new Set(jobs.map((job) => publicCompanyName(job.company)))];
  const preheader =
    companies.length > 2
      ? `${companies.slice(0, 2).join(", ")} e outras entidades estão a recrutar.`
      : `${companies.join(" e ")} ${companies.length === 1 ? "está" : "estão"} a recrutar.`;
  const subject =
    totalNew === 1
      ? `Nova vaga: ${jobs[0].title} — ${publicCompanyName(jobs[0].company)}`
      : `${totalNew} novas ${summary}`;
  const more = totalNew - jobs.length;
  const moreLabel = countLabel(more, "vaga nova", "vagas novas");

  const headline = totalNew === 1 ? "1 vaga nova para ti" : `${totalNew} vagas novas para ti`;
  const moreHtml =
    more > 0
      ? paragraph(`<a href="${listHref}" style="color:${C.primary};font-weight:700;text-decoration:none;">+ mais ${moreLabel} →</a>`, "margin:4px 0 0;")
      : "";
  // O artigo vai no topo, antes da 1.ª vaga: entra no início de `jobs_html`/`jobs_text`, que todos os modelos do CMS têm.
  const jobsHtml = (article ? articleBlock(article) : "") + jobList(jobs, "alerta_diario");
  const jobsText = (article ? articleText(article) : "") + jobs.map((job) => jobText(job, "alerta_diario")).join("\n");

  const base: EmailContent = {
    subject,
    campaign: "alerta_diario",
    html: layout({
      campaign: "alerta_diario",
      preheader,
      title: headline,
      body: `${paragraph(`${escapeHtml(capitalize(summary))}, publicadas desde o último email.`)}
${jobsHtml}
${moreHtml}
${button(listHref, "Ver todas as vagas deste alerta")}`,
      footer: alertFooter(alert),
    }),
    text: [
      `${totalNew === 1 ? "1 vaga nova" : `${totalNew} vagas novas`} — ${summary}`,
      "",
      jobsText,
      ...(more > 0 ? ["", `+ mais ${moreLabel}`] : []),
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
    count_headline: totalNew === 1 ? "1 vaga nova" : `${totalNew} vagas novas`,
    alert_summary: summary,
    alert_summary_capitalized: capitalize(summary),
    jobs_html: jobsHtml,
    jobs_text: jobsText,
    more_html: moreHtml,
    more_text: more > 0 ? `\n\n+ mais ${moreLabel}` : "",
    more_label: moreLabel,
    list_url: listHref,
    manage_url: manageUrl(alert.token),
  }));
  return cms ? { ...base, ...cms } : base;
}
