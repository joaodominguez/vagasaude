/**
 * baseSalary do JobPosting: solo cuando la vacante indica un importe o intervalo en euros con el período
 * dicho de forma explícita («€/mes», «brutos/año», «por hora»). Nunca adivina el período a partir del
 * importe y descarta valores fuera de intervalos plausibles. Función pura (probable con node:test);
 * no afecta al texto visible, que usa parseAnnouncedSalary.
 */

export type JsonLdSalary = {
  currency: "EUR";
  unitText: "HOUR" | "DAY" | "MONTH" | "YEAR";
  value?: number;
  minValue?: number;
  maxValue?: number;
};

const RANGE = {
  HOUR: [4, 300],
  DAY: [20, 2000],
  MONTH: [400, 25000],
  YEAR: [5000, 400000],
} as const;

function fold(text: string) {
  return text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** "1.499,15" / "1499.15" / "25.000" → número (formato es-MX). */
function parseAmount(raw: string) {
  let value = raw.trim().replace(/[.,]+$/, "");
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(value)) value = value.replace(/\./g, "").replace(",", ".");
  else value = value.replace(",", ".");
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function explicitUnit(text: string): JsonLdSalary["unitText"] | null {
  const found = new Set<JsonLdSalary["unitText"]>();
  if (/\/\s*h\b|\bpor hora\b|\/\s*hora\b|\bhora\b/.test(text)) found.add("HOUR");
  if (/\/\s*dia\b|\bpor dia\b|\bdiari[oa]s?\b/.test(text)) found.add("DAY");
  if (/\/\s*mes\b|\bpor mes\b|\bmensual(?:es)?\b|\bal mes\b|\bmes\b/.test(text)) found.add("MONTH");
  if (/\/\s*ano\b|\bpor ano\b|\banual(?:es)?\b|\bal ano\b/.test(text)) found.add("YEAR");
  return found.size === 1 ? [...found][0] : null;
}

export function jsonLdSalary(salary: string | null | undefined): JsonLdSalary | null {
  if (!salary?.trim()) return null;
  const text = fold(salary);
  const amounts = [...salary.matchAll(/(\d[\d.,]*)\s*(?:€|eur(?:os)?\b)|€\s*(\d[\d.,]*)/gi)]
    .map((m) => parseAmount(m[1] || m[2] || ""))
    .filter((n): n is number => n != null);
  if (amounts.length === 0 || amounts.length > 2) return null;
  const unitText = explicitUnit(text);
  if (!unitText) return null;
  const [lo, hi] = RANGE[unitText];
  if (amounts.some((n) => n < lo || n > hi)) return null;
  const out: JsonLdSalary = { currency: "EUR", unitText };
  if (amounts.length === 2) {
    // Solo un intervalo declarado («de X a Y», «X – Y»); dos importes sueltos no son un intervalo.
    if (!/\d\s*(?:€|eur(?:os)?)?\s*(?:a|y|e|hasta|-|–|—)\s*(?:€\s*)?\d/.test(text)) return null;
    out.minValue = Math.min(...amounts);
    out.maxValue = Math.max(...amounts);
  } else if (/\b(?:hasta|maximo|como maximo)\b/.test(text)) out.maxValue = amounts[0];
  else if (/\b(?:desde|a partir de|minimo|mas de|superior a)\b/.test(text)) out.minValue = amounts[0];
  else out.value = amounts[0];
  return out;
}
