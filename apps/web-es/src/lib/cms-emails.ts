import { cmsEmailsFlag, createCmsSource } from "@/lib/cms-content";

/**
 * Modelos de email lidos do CMS (só com CMS_EMAILS=1; desligado = modelos do código).
 * Contrato: GET {CMS_URL}/api/site-content/emails?tenant= -> { updatedAt, version, emails: [{ key, subject, html, text, ... }] }
 * com as chaves confirm, confirmed e digest. Memória -> disco (DATA_DIR/cms-emails-last.json) -> modelo do código.
 * O render é só a substituição de {{var}}: os blocos (jobs_html, more_*, linha opcional do confirm) e as variantes
 * (subject_line, intro, preheader, cta_label, headline) continuam a ser gerados no código.
 * Um marcador desconhecido faz esse email cair no modelo do código (com log).
 */
export type EmailKey = "confirm" | "confirmed" | "digest";
type Template = { subject: string; html: string; text: string };

const KEYS: EmailKey[] = ["confirm", "confirmed", "digest"];

/** Marcadores aceites em cada email (fora disto: modelo inválido -> modelo do código). */
const ALLOWED: Record<EmailKey, string[]> = {
  confirm: ["alert_summary", "alert_summary_capitalized", "confirm_url", "matching_row_html", "matching_row_text", "matching_count_label"],
  confirmed: ["alert_summary", "intro", "preheader", "jobs_html", "jobs_text", "cta_label", "list_url", "manage_url"],
  digest: [
    "subject_line",
    "preheader",
    "headline",
    "count_headline",
    "alert_summary",
    "alert_summary_capitalized",
    "jobs_html",
    "jobs_text",
    "more_html",
    "more_text",
    "more_label",
    "list_url",
    "manage_url",
  ],
};

/** No HTML estes valores entram tal e qual (URLs e blocos já em HTML); todos os outros passam por escapeHtml, como hoje. */
const RAW_IN_HTML = new Set(["confirm_url", "manage_url", "list_url", "jobs_html", "more_html", "matching_row_html"]);

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function parseEmails(body: unknown): Partial<Record<EmailKey, Template>> {
  const list = (body as { emails?: unknown } | null)?.emails;
  if (!Array.isArray(list) || list.length === 0) throw new Error("lista de emails vazia ou inválida");
  const out: Partial<Record<EmailKey, Template>> = {};
  for (const item of list as Array<Record<string, unknown>>) {
    const key = item?.key as EmailKey;
    if (!KEYS.includes(key)) continue;
    if (typeof item.subject !== "string" || typeof item.html !== "string" || typeof item.text !== "string") {
      throw new Error(`email ${key}: faltam subject/html/text`);
    }
    if (!item.subject || !item.html || !item.text) throw new Error(`email ${key}: campo vazio`);
    out[key] = { subject: item.subject, html: item.html, text: item.text };
  }
  if (Object.keys(out).length === 0) throw new Error("nenhum email conhecido");
  return out;
}

const source = createCmsSource<Partial<Record<EmailKey, Template>>>({
  name: "emails",
  endpoint: "/api/site-content/emails",
  tenant: true,
  parse: parseEmails,
  flag: cmsEmailsFlag,
});

export const refreshEmails = source.refresh;

/** Erro de validação de um modelo (marcadores desconhecidos ou sintaxe estranha) ou null. */
export function templateError(key: EmailKey, tpl: Template): string | null {
  const allowed = new Set(ALLOWED[key]);
  for (const [field, text] of Object.entries(tpl)) {
    const stripped = text.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => {
      if (!allowed.has(name)) throw new Error(`marcador desconhecido em ${field}: {{${name}}}`);
      return "";
    });
    if (/\{\{|\}\}/.test(stripped)) return `sintaxe de marcador inválida em ${field}`;
  }
  return null;
}

const checked = new Map<string, string | null>();

function render(text: string, vars: Record<string, string>, html: boolean) {
  return text.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => {
    const value = vars[name];
    if (value === undefined) throw new Error(`marcador em falta: {{${name}}}`);
    return html && !RAW_IN_HTML.has(name) ? escapeHtml(value) : value;
  });
}

let override: { key: EmailKey; tpl: Template } | null = null;

/** Corre `fn` (síncrona) com `tpl` como modelo de `key`, sem tocar no CMS; os erros do modelo propagam-se. Só para a validação. */
export function withTemplateOverride<T>(key: EmailKey, tpl: Template, fn: () => T): T {
  override = { key, tpl };
  try {
    return fn();
  } finally {
    override = null;
  }
}

function renderTemplate(tpl: Template, getVars: () => Record<string, string>): Template {
  const vars = getVars();
  return {
    subject: render(tpl.subject, vars, false),
    html: render(tpl.html, vars, true),
    text: render(tpl.text, vars, false),
  };
}

/**
 * Email renderizado com o modelo do CMS, ou null (desligado, sem cópia, modelo inválido): o chamador usa o
 * modelo do código. `getVars` só corre se houver modelo (poupa trabalho com o CMS desligado); os valores são em texto simples; o HTML escapa-os aqui, exceto URLs e blocos HTML.
 */
export function renderCmsEmail(key: EmailKey, getVars: () => Record<string, string>): Template | null {
  // validación (POST /api/emails/validate): usa el modelo candidato y propaga los errores en lugar de caer en el código
  if (override?.key === key) {
    const err = templateError(key, override.tpl);
    if (err) throw new Error(err);
    return renderTemplate(override.tpl, getVars);
  }
  const tpl = source.read()?.[key];
  if (!tpl) return null;
  try {
    const memoKey = `${key}\u0000${tpl.subject}\u0000${tpl.html}\u0000${tpl.text}`;
    let err = checked.get(memoKey);
    if (err === undefined) {
      try {
        err = templateError(key, tpl);
      } catch (error) {
        err = (error as Error).message;
      }
      if (checked.size > 20) checked.clear();
      checked.set(memoKey, err);
    }
    if (err) throw new Error(err);
    return renderTemplate(tpl, getVars);
  } catch (error) {
    source.log(`email "${key}" recusado, usa-se o modelo do código (${(error as Error).message})`);
    return null;
  }
}
