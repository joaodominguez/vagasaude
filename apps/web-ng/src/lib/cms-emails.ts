import { cmsEmailsFlag, createCmsSource } from "@/lib/cms-content";

/**
 * Email templates read from the CMS (only with CMS_EMAILS=1; off = code templates).
 * Contrato: GET {CMS_URL}/api/site-content/emails?tenant= -> { updatedAt, version, emails: [{ key, subject, html, text, ... }] }
 * with the keys confirm, confirmed and digest. Memory -> disk (DATA_DIR/cms-emails-last.json) -> code template.
 * Rendering is just {{var}} substitution: the blocks (jobs_html, more_*, optional confirm line) and the variants
 * (subject_line, intro, preheader, cta_label, headline) are still generated in code.
 * An unknown placeholder makes that email fall back to the code template (with a log).
 */
export type EmailKey = "confirm" | "confirmed" | "digest";
type Template = { subject: string; html: string; text: string };

const KEYS: EmailKey[] = ["confirm", "confirmed", "digest"];

/** Placeholders accepted in each email (anything else: invalid template -> code template). */
const ALLOWED: Record<EmailKey, string[]> = {
  confirm: ["alert_summary", "alert_summary_capitalized", "confirm_url", "matching_row_html", "matching_row_text"],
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
    "list_url",
    "manage_url",
  ],
};

/** In the HTML these values go in as they are (URLs and blocks already in HTML); all others go through escapeHtml, as before. */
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
  if (!Array.isArray(list) || list.length === 0) throw new Error("email list empty or invalid");
  const out: Partial<Record<EmailKey, Template>> = {};
  for (const item of list as Array<Record<string, unknown>>) {
    const key = item?.key as EmailKey;
    if (!KEYS.includes(key)) continue;
    if (typeof item.subject !== "string" || typeof item.html !== "string" || typeof item.text !== "string") {
      throw new Error(`email ${key}: subject/html/text missing`);
    }
    if (!item.subject || !item.html || !item.text) throw new Error(`email ${key}: empty field`);
    out[key] = { subject: item.subject, html: item.html, text: item.text };
  }
  if (Object.keys(out).length === 0) throw new Error("no known email");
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

/** Validation error for a template (unknown placeholders or odd syntax) or null. */
export function templateError(key: EmailKey, tpl: Template): string | null {
  const allowed = new Set(ALLOWED[key]);
  for (const [field, text] of Object.entries(tpl)) {
    const stripped = text.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => {
      if (!allowed.has(name)) throw new Error(`unknown placeholder in ${field}: {{${name}}}`);
      return "";
    });
    if (/\{\{|\}\}/.test(stripped)) return `invalid placeholder syntax in ${field}`;
  }
  return null;
}

const checked = new Map<string, string | null>();

function render(text: string, vars: Record<string, string>, html: boolean) {
  return text.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => {
    const value = vars[name];
    if (value === undefined) throw new Error(`missing placeholder: {{${name}}}`);
    return html && !RAW_IN_HTML.has(name) ? escapeHtml(value) : value;
  });
}

/**
 * Email rendered with the CMS template, or null (off, no copy, invalid template): the caller uses the
 * code template. `getVars` only runs if there is a template (saves work when the CMS is off); values are plain text; the HTML escapes them here, except URLs and HTML blocks.
 */
export function renderCmsEmail(key: EmailKey, getVars: () => Record<string, string>): Template | null {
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
    const vars = getVars();
    return {
      subject: render(tpl.subject, vars, false),
      html: render(tpl.html, vars, true),
      text: render(tpl.text, vars, false),
    };
  } catch (error) {
    source.log(`email "${key}" rejected, using the code template (${(error as Error).message})`);
    return null;
  }
}
