import { compactBandoTitle, displayTitle, foldText, fromAllCaps } from "@/lib/display-title";
import { CONCELHOS_BY_DISTRICT } from "@/lib/concelhos-data";
import { companyDisplay } from "@/lib/job-display";
import { emLocal } from "@/lib/pt-locative";

/**
 * <title> das páginas de vaga (25t / D20, 09/12/2026; o mesmo método do BR 04/12 e do ES 08/12). Antes: título da
 * fonte + « — empresa» + « | VagaSaúde»: mediana 80 caracteres, 2 478 de 2 904 acima de 60 (o Google corta), com
 * «(m/f)», «| Serviço | Unidade», «, E.P.E.», «Lda», MAIÚSCULAS. Agora: «Cargo em Cidade — Empresa», ≤ 60 caracteres.
 * Preferência: com empresa e marca → com empresa → sem empresa com marca → sem empresa → só o primeiro troço do cargo
 * → corte limpo. Concursos (BEP/DRE): sem o prefixo do procedimento, como nos cartões. Não muda slug, canonical, H1,
 * descrição nem JSON-LD. Funções puras.
 */

const BRAND = " | VagaSaúde";
const MAX = 60;

const ZERO_WIDTH_RE = /[​-‍﻿]/g;
/** «(m/f)», «M/F», «(f/m)», «H/M». */
const GENDER_RE = /\s*\(?\b(?:m\s*\/\s*f|f\s*\/\s*m|h\s*\/\s*m|m\s*\/\s*h)\b\.?\)?/gi;
/** Forma jurídica no fim do nome: «, E.P.E.», «, Lda», «S.A.», «I.P.», «Unipessoal». */
const LEGAL_FORM_RE =
  /[\s,]+(?:E\.?\s?P\.?\s?E\.?|I\.?\s?P\.?|S\.?\s?A\.?|Lda\.?|Limitada|Unipessoal|Sociedade Unipessoal)\s*$/i;

function mostlyCaps(text: string): boolean {
  const letters = text.replace(/[^\p{L}]/gu, "");
  const upper = letters.replace(/[^\p{Lu}]/gu, "").length;
  return letters.length >= 6 && upper / letters.length >= 0.75;
}

function unCapsSegments(text: string): string {
  if (mostlyCaps(text)) return fromAllCaps(text);
  return text
    .split(/(\s+[-–—]\s+)/)
    .map((segment) => (mostlyCaps(segment) ? fromAllCaps(segment) : segment))
    .join("");
}

/**
 * «Unidade Local de Saúde de Matosinhos, E.P.E.» → «ULS Matosinhos»; «Matos Clinic , Lda» → «Matos Clinic»;
 * «Região Autónoma dos Açores - Secretaria Regional…» → «Região Autónoma dos Açores»; «Grupo X (GX)» → «GX».
 * IEFP/SNE, confidencial ou sem nome → "" (não é um empregador).
 */
export function shortCompany(company: string | null | undefined): string {
  const { label, generic } = companyDisplay(company);
  if (generic) return "";
  let out = label.replace(ZERO_WIDTH_RE, "").replace(/\s+/g, " ").trim();
  const acronym = out.match(/\(([\p{L}\d&.\-]{2,12})\)\s*$/u);
  if (acronym && /\p{Lu}/u.test(acronym[1])) return acronym[1];
  out = out.replace(/\s*\([^)]*\)\s*$/, "").split(/\s+[—–-]\s+/)[0];
  out = out.replace(/^Unidade Local de Sa[uú]de\s+(?:(?:de|do|da|dos|das)\s+)?/i, "ULS ");
  let prev: string;
  do {
    prev = out;
    out = out.replace(LEGAL_FORM_RE, "").replace(/[\s.,;:]+$/, "");
  } while (out !== prev);
  if (mostlyCaps(out)) out = fromAllCaps(out);
  return out.trim();
}

/** Palavras de ligação que não podem fechar um título cortado. */
const TRAILING_CONNECTOR_RE = /\s+(?:de|do|da|dos|das|em|no|na|nos|nas|para|com|por|ao|à|a|e|ou|o|os|as)$/i;

function cutAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const slice = text.slice(0, max - 1);
  const space = slice.lastIndexOf(" ");
  let base = space > max * 0.6 ? slice.slice(0, space) : slice;
  let prev: string;
  do {
    prev = base;
    base = base.replace(/[\s,;:–—\-/(|]+$/, "").replace(TRAILING_CONNECTOR_RE, "");
  } while (base !== prev);
  return `${base}…`;
}

/**
 * Cargo para o <title>: «Enfermeiro (m/f) | Cuidados Intensivos | CUF Descobertas» → «Enfermeiro (Cuidados
 * Intensivos)»; «… - Trofa Saúde Penafiel (Trofa)»: parêntese final que repete a empresa ou a cidade sai;
 * MAIÚSCULAS → capitalização normal.
 */
export function cleanRole(role: string, place: { company?: string; city?: string } = {}): string {
  let out = role.replace(ZERO_WIDTH_RE, "").replace(GENDER_RE, "").replace(/\s+/g, " ").trim();
  const parts = out.split(/\s*\|\s*/).map((part) => part.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const qualifier = parts[1];
    const plain = qualifier.length <= 30 && !/[()]|\s[-–—]\s/.test(qualifier);
    out = plain ? `${parts[0]} (${qualifier})` : parts[0];
  }
  const tail = out.match(/\s*\(([^()]+)\)\s*$/);
  if (tail) {
    const inside = foldText(tail[1]);
    const company = foldText(place.company || "").split(/\s+/)[0] || "";
    const city = foldText(place.city || "");
    const repeats =
      (company.length >= 4 && inside.includes(company)) || (city && (inside.includes(city) || city.includes(inside)));
    if (repeats && out.length - tail[0].length >= 4) out = out.slice(0, out.length - tail[0].length).trim();
  }
  out = unCapsSegments(out).replace(/[\s,;:·\-–—/|(]+$/, "").trim();
  return out.charAt(0).toLocaleUpperCase("pt-PT") + out.slice(1);
}

export type JobTitleTag = { title: string; absolute: boolean };

export function jobTitleTag(
  job: { title: string; company?: string | null; city?: string | null; district?: string | null; concelho?: string | null },
  options: { bando?: boolean } = {},
): JobTitleTag {
  const company = shortCompany(job.company);
  const rawCity = (job.city || "").trim();
  // Lugar genérico («Portugal», «Remoto»): não entra no título.
  const genericPlace = /^(?:portugal|nacional|remoto|todo o pais|todo o territorio|varios locais)$/.test(foldText(rawCity));
  // A fonte às vezes dá a cidade sem acentos («Famalicao»): usar a grafia do título da vaga, se a tiver.
  const at = rawCity ? foldText(job.title).indexOf(foldText(rawCity)) : -1;
  const city = genericPlace ? "" : at >= 0 && foldText(job.title).length === job.title.length
    ? job.title.slice(at, at + rawCity.length)
    : rawCity;
  const base = options.bando
    ? compactBandoTitle(job.title.trim().replace(/(?:…|\.{2,})+\s*$/, "")).title
    : displayTitle(job.title, { company: job.company, city: job.city, district: job.district });
  const role = cleanRole(base, { company: job.company ?? undefined, city });

  // Só há distrito (sem concelho) e o cargo já traz um lugar («Nutricionista - Ovar»): não juntar o distrito.
  const regionOnly = Boolean(city) && !job.concelho;
  // Concelhos do distrito: «Assistente Dentária Póvoa de Varzim» (distrito Porto) já diz onde é.
  const districtPlaces = regionOnly ? (CONCELHOS_BY_DISTRICT[job.district || city] ?? []).map(foldText) : [];
  const cityParts = foldText(city).split(/\s*[/,]\s*/).filter((part) => part.length >= 3);
  const mentions = (r: string) => {
    const f = ` ${foldText(r).replace(/[^a-z0-9]+/g, " ")} `;
    return (
      cityParts.some((part) => foldText(r).includes(part)) ||
      districtPlaces.some((place) => place.length >= 4 && f.includes(` ${place.replace(/[^a-z0-9]+/g, " ")} `)) ||
      (regionOnly && /\s[-–—/]\s|\(/.test(r))
    );
  };
  const hasCity = Boolean(city) && !mentions(role);
  const withCity = (r: string) => (hasCity && !mentions(r) ? `${r} ${emLocal(city)}` : r);
  const withCompany = (text: string, r: string) =>
    company && !foldText(r).includes(foldText(company)) ? `${text} — ${company}` : text;

  const roleCity = withCity(role);
  const full = withCompany(roleCity, role);
  if ((full + BRAND).length <= MAX) return { title: full, absolute: false };
  if (full.length <= MAX) return { title: full, absolute: true };
  if ((roleCity + BRAND).length <= MAX) return { title: roleCity, absolute: false };
  if (roleCity.length <= MAX) return { title: roleCity, absolute: true };
  if (role.length <= MAX) return { title: role, absolute: (role + BRAND).length > MAX };

  // «Auxiliar de Manutenção - Trofa Saúde Penafiel…»: o primeiro troço já é o cargo.
  const head = role.split(/\s+[-–—]\s+/)[0].trim();
  if (head.length >= 6 && head !== role) {
    const headCity = withCity(head);
    const headFull = withCompany(headCity, head);
    if (headFull.length <= MAX) return { title: headFull, absolute: (headFull + BRAND).length > MAX };
    if (headCity.length <= MAX) return { title: headCity, absolute: (headCity + BRAND).length > MAX };
    if (head.length <= MAX) return { title: head, absolute: (head + BRAND).length > MAX };
  }
  return { title: cutAtWord(roleCity, MAX), absolute: true };
}
