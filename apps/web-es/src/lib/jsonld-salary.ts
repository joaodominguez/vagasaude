/**
 * baseSalary do JobPosting: solo cuando la vacante indica un importe o intervalo en pesos mexicanos (MXN) con el
 * período dicho de forma explícita («$/mes», «mensuales», «por hora»). Nunca adivina el período a partir del
 * importe y descarta valores fuera de intervalos plausibles. Función pura (probable con node:test);
 * no afecta al texto visible, que usa parseAnnouncedSalary.
 */

export type JsonLdSalary = {
  currency: "MXN";
  unitText: "HOUR" | "DAY" | "MONTH" | "YEAR";
  value?: number;
  minValue?: number;
  maxValue?: number;
};

const RANGE = {
  HOUR: [30, 3000],
  DAY: [150, 10000],
  MONTH: [2000, 250000],
  YEAR: [24000, 3000000],
} as const;

function fold(text: string) {
  return text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** "25,000" / "25,000.50" / "25000" → número (formato es-MX: coma de miles, punto decimal). */
function parseAmount(raw: string) {
  let value = raw.trim().replace(/[.,]+$/, "");
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(value)) value = value.replace(/,/g, "");
  else if (/^\d{1,3}(?:\.\d{3})+$/.test(value)) value = value.replace(/\./g, "");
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
  const amounts = [...salary.matchAll(/\$\s*(\d[\d.,]*)|(\d[\d.,]*)\s*(?:mxn|m\.n\.|pesos?\b)/gi)]
    .map((m) => parseAmount(m[1] || m[2] || ""))
    .filter((n): n is number => n != null);
  if (amounts.length === 0 || amounts.length > 2) return null;
  const unitText = explicitUnit(text);
  if (!unitText) return null;
  const [lo, hi] = RANGE[unitText];
  if (amounts.some((n) => n < lo || n > hi)) return null;
  const out: JsonLdSalary = { currency: "MXN", unitText };
  if (amounts.length === 2) {
    // Solo un intervalo declarado («de X a Y», «X – Y»); dos importes sueltos no son un intervalo.
    if (!/\d\s*(?:mxn|pesos?)?\s*(?:a|y|e|hasta|-|–|—)\s*(?:\$\s*)?\d/.test(text)) return null;
    out.minValue = Math.min(...amounts);
    out.maxValue = Math.max(...amounts);
  } else if (/\b(?:hasta|maximo|como maximo)\b/.test(text)) out.maxValue = amounts[0];
  else if (/\b(?:desde|a partir de|minimo|mas de|superior a)\b/.test(text)) out.minValue = amounts[0];
  else out.value = amounts[0];
  return out;
}
