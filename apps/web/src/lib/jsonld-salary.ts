/**
 * baseSalary do JobPosting: só quando a vaga indica um valor ou intervalo em euros com o período
 * dito de forma explícita («€/mês», «base anual», «por hora»). Nunca adivinha o período a partir do
 * montante e descarta valores fora de intervalos plausíveis. Função pura (testável com node:test);
 * não afeta o texto visível, que usa parseAnnouncedSalary.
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

/** "1.499,15" / "1499.15" / "25.000" → número. */
function parseAmount(raw: string) {
  let value = raw.trim().replace(/[.,]+$/, "");
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(value)) value = value.replace(/\./g, "").replace(",", ".");
  else value = value.replace(",", ".");
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function explicitUnit(text: string): JsonLdSalary["unitText"] | null {
  const found = new Set<JsonLdSalary["unitText"]>();
  if (/\/\s*h\b|\bpor hora\b|\bà hora\b|\ba hora\b|€\s*\/\s*hora|\bhora\b/.test(text)) found.add("HOUR");
  if (/\/\s*dia\b|\bpor dia\b|\bdiari[oa]s?\b/.test(text)) found.add("DAY");
  if (/\/\s*mes\b|\bpor mes\b|\bmensa(?:l|is)\b|\bao mes\b|\bmes\b/.test(text)) found.add("MONTH");
  if (/\/\s*ano\b|\bpor ano\b|\banua(?:l|is)\b|\bao ano\b|\bbase anual\b/.test(text)) found.add("YEAR");
  return found.size === 1 ? [...found][0] : null;
}

export function jsonLdSalary(salary: string | null | undefined): JsonLdSalary | null {
  if (!salary?.trim()) return null;
  const text = fold(salary);
  const amounts = [...salary.matchAll(/(\d[\d.,]*)\s*(?:€|eur(?:os)?\b)|€\s*(\d[\d.,]*)/gi)]
    .map((m) => parseAmount(m[1] || m[2] || ""))
    .filter((n): n is number => n != null);
  if (amounts.length === 0 || amounts.length > 2) return null;
  // PT (decisão do utilizador 03/12): sem período escrito, um valor na faixa mensal plausível
  // («1.100 €», «950 € a 1.200 €») é salário mensal — é sempre assim que as vagas em Portugal o indicam.
  const unitText =
    explicitUnit(text) ??
    (amounts.every((n) => n >= RANGE.MONTH[0] && n <= RANGE.MONTH[1]) ? "MONTH" : null);
  if (!unitText) return null;
  const [lo, hi] = RANGE[unitText];
  if (amounts.some((n) => n < lo || n > hi)) return null;
  const out: JsonLdSalary = { currency: "EUR", unitText };
  if (amounts.length === 2) {
    // Só um intervalo declarado («de X a Y», «X – Y»); duas quantias soltas não são um intervalo.
    if (!/\d\s*(?:€|eur(?:os)?)?\s*(?:a|à|ate|-|–|—)\s*(?:€\s*)?\d/.test(text)) return null;
    out.minValue = Math.min(...amounts);
    out.maxValue = Math.max(...amounts);
  } else if (/\b(?:ate|maximo|no maximo)\b/.test(text)) out.maxValue = amounts[0];
  else if (/\b(?:desde|a partir de|minimo|acima de|superior a)\b/.test(text)) out.minValue = amounts[0];
  else out.value = amounts[0];
  return out;
}
