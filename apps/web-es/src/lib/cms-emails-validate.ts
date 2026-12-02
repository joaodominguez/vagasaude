import type { StoredAlert } from "@/lib/alerts";
import { alertConfirmEmail, alertConfirmedEmail, newJobsDigestEmail } from "@/lib/email";
import { withTemplateOverride, type EmailKey } from "@/lib/cms-emails";
import type { JobCardData } from "@/lib/job-store";

/**
 * Validação de um modelo de email antes de o CMS o guardar (POST /api/emails/validate). Não envia nada.
 * Passos: forma do pedido -> marcadores obrigatórios -> render REAL do modelo (as funções de email.ts, com o modelo candidato)
 * sobre dados de exemplo (1 e 3 vagas, filtros diferentes, caracteres especiais) -> HTML sem erros de estrutura.
 * Módulo sem dependências do site além de email.ts / cms-emails.ts / alerts / job-store: copia-se para os outros sites.
 */
const KEYS: EmailKey[] = ["confirm", "confirmed", "digest"];

/** Marcadores sem os quais o email deixa de servir (campo -> marcadores). */
const REQUIRED: Record<EmailKey, Partial<Record<"subject" | "html" | "text", string[]>>> = {
  confirm: { html: ["confirm_url"], text: ["confirm_url"] },
  confirmed: { html: ["list_url", "manage_url"], text: ["manage_url"] },
  digest: { subject: ["subject_line"], html: ["jobs_html", "list_url", "manage_url"], text: ["jobs_text", "manage_url"] },
};

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);

/** Erro de estrutura do HTML (etiqueta sem fechar/abrir, `<` solto, <table> desequilibrada) ou null. Ignora comentários e <!doctype>. */
export function htmlStructureError(html: string): string | null {
  const src = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<!doctype[^>]*>/gi, "");
  const stack: string[] = [];
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^'">])*)(\/?)>|<(?![a-zA-Z/!])|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    if (m[2] === undefined) {
      // `<` que não fecha uma etiqueta
      const around = src.slice(m.index, m.index + 40).replace(/\s+/g, " ");
      return `HTML inválido: «<» sem etiqueta completa perto de «${around}»`;
    }
    const closing = m[1] === "/";
    const tag = m[2].toLowerCase();
    if (VOID.has(tag) || m[4] === "/") continue;
    if (!closing) {
      stack.push(tag);
      continue;
    }
    const top = stack[stack.length - 1];
    if (top === tag) {
      stack.pop();
      continue;
    }
    if (!stack.includes(tag)) return `HTML inválido: </${tag}> sem <${tag}> aberta`;
    // fecho de um elemento acima de outros ainda abertos
    return `HTML inválido: <${top}> sem fechar antes de </${tag}>${tag === "table" || top === "table" || tag === "tr" || tag === "td" ? " (tabela desequilibrada)" : ""}`;
  }
  if (stack.length) {
    const open = stack[stack.length - 1];
    return `HTML inválido: <${open}> sem fechar${stack.includes("table") ? " (tabela desequilibrada)" : ""}`;
  }
  const unclosed = /<[a-zA-Z/][^>]*$/.exec(src);
  if (unclosed) return `HTML inválido: etiqueta sem «>» no fim («${unclosed[0].slice(0, 40)}»)`;
  return null;
}

const iso = (days: number) => new Date(Date.now() - days * 864e5).toISOString();
const job = (i: number, extra: Partial<JobCardData> = {}): JobCardData => ({
  slug: `ejemplo-${i}`,
  title: `Oferta de ejemplo ${i}`,
  company: `Entidad de ejemplo ${i}`,
  district: "Andalucía",
  city: `Sevilla, Andalucía`,
  sector: "Público",
  contract: "Indefinido",
  profession: "Enfermería",
  publishedLabel: "",
  publishedAt: iso(1),
  expiresAt: null,
  description: "descripción",
  requirements: [],
  responsibilities: [],
  applicationUrl: "https://example.com",
  salary: null,
  ...extra,
});
const jobs = (n: number) => Array.from({ length: n }, (_, i) => job(i + 1));
const alert = (filters: Partial<StoredAlert["filters"]> = {}): StoredAlert => ({
  id: "ejemplo",
  email: "ejemplo@example.com",
  token: "TOKENEJEMPLO",
  status: "active",
  filters: { district: "Andalucía", profession: "Enfermería", sector: null, ...filters },
  createdAt: "",
  updatedAt: "",
  confirmedAt: null,
  unsubscribedAt: null,
});

const SPECIAL = [
  job(1, { title: `Título & <b>"x"</b> 'y'`, company: `Entidad <&> "Q" 'R'`, salary: "24.000 € brutos/año", sector: "Concertado", contract: "" }),
  job(2, { sector: "Privado", contract: "Temporal" }),
];

/** Cenários de exemplo de cada email: cada um devolve o conteúdo renderizado. */
const SCENARIOS: Record<EmailKey, Array<() => { subject: string; html: string; text?: string }>> = {
  confirm: [
    () => alertConfirmEmail(alert(), 0),
    () => alertConfirmEmail(alert(), 1),
    () => alertConfirmEmail(alert({ profession: null, district: null, sector: "Privado" }), 1234),
    () => alertConfirmEmail(alert({ profession: "Técnico & <Auxiliar>" }), 7),
  ],
  confirmed: [
    () => alertConfirmedEmail(alert(), jobs(1), []),
    () => alertConfirmedEmail(alert(), jobs(3), []),
    () => alertConfirmedEmail(alert(), [], []),
    () => alertConfirmedEmail(alert({ profession: "Técnico & <Auxiliar>", sector: "Público" }), SPECIAL, []),
  ],
  digest: [
    () => newJobsDigestEmail(alert(), jobs(1), 1, []),
    () => newJobsDigestEmail(alert(), jobs(3), 3, []),
    () => newJobsDigestEmail(alert(), jobs(3), 40, []),
    () => newJobsDigestEmail(alert({ profession: "Técnico & <Auxiliar>" }), SPECIAL, 2, []),
    () => newJobsDigestEmail(alert({ profession: "Técnico & <Auxiliar>" }), [SPECIAL[0]], 1, []),
  ],
};

/** Mensagem de erro legível, ou null se o modelo estiver bem. Nunca envia emails. */
export function validateEmailTemplate(input: { key: unknown; subject: unknown; html: unknown; text: unknown }): string | null {
  const key = input.key as EmailKey;
  if (!KEYS.includes(key)) return `email desconhecido: «${String(input.key)}» (esperado: ${KEYS.join(", ")})`;
  const { subject, html, text } = input;
  if (typeof subject !== "string" || typeof html !== "string" || typeof text !== "string") return "faltam subject, html e text (texto)";
  if (!subject.trim() || !html.trim() || !text.trim()) return "subject, html e text não podem estar vazios";
  const tpl = { subject, html, text };
  for (const [field, names] of Object.entries(REQUIRED[key]) as Array<["subject" | "html" | "text", string[]]>) {
    for (const name of names) {
      if (!tpl[field].includes(`{{${name}}}`)) return `falta o marcador obrigatório {{${name}}} em ${field}`;
    }
  }
  const htmlErr = htmlStructureError(html);
  if (htmlErr) return htmlErr;
  try {
    withTemplateOverride(key, tpl, () => {
      SCENARIOS[key].forEach((run, i) => {
        const out = run();
        if (!out.subject.trim()) throw new Error(`assunto vazio no exemplo ${i + 1}`);
        if (/\{\{|\}\}/.test(out.subject + out.html + (out.text ?? ""))) throw new Error(`sobraram «{{» ou «}}» no resultado do exemplo ${i + 1}`);
        const rendered = htmlStructureError(out.html);
        if (rendered) throw new Error(`${rendered} (no render do exemplo ${i + 1})`);
      });
    });
  } catch (error) {
    return (error as Error).message;
  }
  return null;
}
