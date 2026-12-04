import { displayTitle, fromAllCaps } from "@/lib/display-title";

/**
 * <title> das páginas de vaga (04/12, auditoria SEO do BR e Bing «Title too long»): antes era o título da fonte
 * + empresa + « | VagaSaúde» (mediana 83 caracteres, 9 em 40 em MAIÚSCULAS). Agora usa o título limpo do H1
 * (displayTitle: sem MAIÚSCULAS nem prefixos/sufixos de local) no formato «Cargo em Cidade — Empresa», ≤ 60
 * caracteres. Ordem de preferência: com empresa e marca → com empresa → sem empresa com marca → sem empresa →
 * corte elegante. Não muda slug, canonical nem robots. Função pura.
 */

const BRAND = " | VagaSaúde";
const MAX = 60;

/** Cidades que levam artigo: «no Rio de Janeiro», «no Recife». */
const CITY_WITH_NO = new Set(["Rio de Janeiro", "Recife", "Crato", "Cabo de Santo Agostinho", "Rio Grande"]);

export function emCidade(city: string): string {
  return `${CITY_WITH_NO.has(city) ? "no" : "em"} ${city}`;
}

/** «Rede X (Unidade Y)» → «Rede X»; «Rede X — Unidade Y» → «Rede X». */
export function shortCompany(company: string | null | undefined): string {
  return (company || "")
    .replace(/\s*\([^)]*\)\s*$/, "")
    .split(/\s+[—–-]\s+/)[0]
    .trim();
}

function cutAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const slice = text.slice(0, max - 1);
  const space = slice.lastIndexOf(" ");
  const base = space > max * 0.6 ? slice.slice(0, space) : slice;
  return `${base.replace(/[\s,;:–—-]+$/, "")}…`;
}

/**
 * Limpeza extra para o <title>: «Cargo | Setor | Unidade» → «Cargo (Setor)» (as fontes Pandapé/Gupy juntam a unidade);
 * quase tudo em MAIÚSCULAS («TÉCNICO DE ENFERMAGEM SAMU - Edital No. 03/2026», que o displayTitle não apanha por
 * causa do «No.») → capitalização normal.
 */
/** Siglas de 4+ letras que o fromAllCaps passaria a «Samu», «Caps»… */
const ACRONYMS_RE = /\b(?:samu|caps|sesmt|ccih|ubsf|aps|ciaps)\b/gi;

function mostlyCaps(text: string): boolean {
  const letters = text.replace(/[^\p{L}]/gu, "");
  const upper = letters.replace(/[^\p{Lu}]/gu, "").length;
  return letters.length >= 6 && upper / letters.length >= 0.75;
}

/** Palavras de 3 letras que o fromAllCaps deixa em maiúsculas como se fossem siglas («RIO», «SÃO», «SUL»). */
const SHORT_WORDS_RE = /\b(?:RIO|SÃO|SUL|BOA|BOM|MAR|SOL|LAR|PAZ|LUZ|DOM|VAL)\b/gu;

function unCaps(text: string): string {
  return fromAllCaps(text)
    .replace(ACRONYMS_RE, (word) => word.toUpperCase())
    .replace(SHORT_WORDS_RE, (word) => word.charAt(0) + word.slice(1).toLocaleLowerCase("pt-BR"));
}

export function cleanRole(role: string): string {
  // «(PP) Farmacêutico(a)…»: código interno da fonte no início (Preço Popular).
  let out = role.replace(/^\([A-Z]{1,4}\)\s*/, "");
  const parts = out.split(/\s+\|\s+/).map((part) => part.trim()).filter(Boolean);
  if (parts.length >= 2) out = parts[1].length <= 30 ? `${parts[0]} (${parts[1]})` : parts[0];
  if (mostlyCaps(out)) {
    out = unCaps(out);
  } else {
    // Só um pedaço em MAIÚSCULAS («Farmacêutico(a) - BARRA DO RIO CERRO»): corrigir esse pedaço.
    out = out
      .split(/(\s+[-–—]\s+)/)
      .map((segment) => (mostlyCaps(segment) ? unCaps(segment) : segment))
      .join("");
  }
  return out.charAt(0).toLocaleUpperCase("pt-BR") + out.slice(1);
}

export type JobTitleTag = { title: string; absolute: boolean };

export function jobTitleTag(job: {
  title: string;
  company?: string | null;
  city?: string | null;
  district?: string | null;
}): JobTitleTag {
  const role = cleanRole(
    displayTitle(job.title, {
      city: job.city ?? undefined,
      district: job.district ?? undefined,
      company: job.company ?? undefined,
    } as Parameters<typeof displayTitle>[1]),
  );
  const lower = (text: string) => text.toLocaleLowerCase("pt-BR");
  const city = (job.city || "").trim();
  const hasCity = Boolean(city) && !lower(role).includes(lower(city));
  const roleCity = hasCity ? `${role} ${emCidade(city)}` : role;
  const company = shortCompany(job.company);
  const full = company && !lower(role).includes(lower(company)) ? `${roleCity} — ${company}` : roleCity;

  if ((full + BRAND).length <= MAX) return { title: full, absolute: false };
  if (full.length <= MAX) return { title: full, absolute: true };
  if ((roleCity + BRAND).length <= MAX) return { title: roleCity, absolute: false };
  if (roleCity.length <= MAX) return { title: roleCity, absolute: true };
  return { title: cutAtWord(roleCity, MAX), absolute: true };
}
