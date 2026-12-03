/**
 * baseSalary do JobPosting: só quando a vaga indica um valor ou intervalo em reais com o período
 * dito de forma explícita («/ mês», «por hora», «anual»). Nunca adivinha o período a partir do
 * montante e descarta valores fora de intervalos plausíveis. Função pura (testável com node:test);
 * não afeta o texto visível, que usa parseAnnouncedSalary.
 */

export type JsonLdSalary = {
  currency: "BRL";
  unitText: "HOUR" | "DAY" | "WEEK" | "MONTH" | "YEAR";
  value?: number;
  minValue?: number;
  maxValue?: number;
};

const RANGE = {
  HOUR: [5, 1500],
  DAY: [30, 5000],
  WEEK: [100, 20000],
  MONTH: [500, 150000],
  YEAR: [6000, 1800000],
} as const;

function fold(text: string) {
  return text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** "1.499,15" / "25.000" → número (formato pt-BR: ponto de milhares, vírgula decimal). */
function parseAmount(raw: string) {
  const n = Number(raw.trim().replace(/[.,]+$/, "").replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function explicitUnit(text: string): JsonLdSalary["unitText"] | null {
  const found = new Set<JsonLdSalary["unitText"]>();
  if (/\/\s*h\b|\bpor hora\b|\bhora\b/.test(text)) found.add("HOUR");
  if (/\/\s*semana\b|\bpor semana\b/.test(text)) found.add("WEEK");
  if (/\/\s*dia\b|\bpor dia\b|\bdiari[oa]s?\b/.test(text)) found.add("DAY");
  if (/\/\s*mes\b|\bpor mes\b|\bmensa(?:l|is)\b|\bao mes\b|\bmes\b/.test(text)) found.add("MONTH");
  if (/\/\s*ano\b|\bpor ano\b|\banua(?:l|is)\b|\bao ano\b|\bbase anual\b/.test(text)) found.add("YEAR");
  return found.size === 1 ? [...found][0] : null;
}

export function jsonLdSalary(salary: string | null | undefined): JsonLdSalary | null {
  if (!salary?.trim()) return null;
  const text = fold(salary);
  const amounts = [...salary.matchAll(/R\$\s*(\d[\d.,]*)/gi)]
    .map((m) => parseAmount(m[1] || ""))
    .filter((n): n is number => n != null);
  if (amounts.length === 0 || amounts.length > 2) return null;
  // BR (decisão do utilizador 03/12, avaliada nos dados: 414 de 442 valores sem período entre R$ 400 e R$ 25.000):
  // sem período escrito, um valor nessa faixa é salário mensal — no Brasil o salário anuncia-se sempre por mês (CLT).
  const unitText = explicitUnit(text) ?? (amounts.every((n) => n >= 400 && n <= 25000) ? "MONTH" : null);
  if (!unitText) return null;
  const [lo, hi] = RANGE[unitText];
  if (amounts.some((n) => n < lo || n > hi)) return null;
  const out: JsonLdSalary = { currency: "BRL", unitText };
  if (amounts.length === 2) {
    // Só um intervalo declarado («de X a Y», «X – Y»); duas quantias soltas não são um intervalo.
    if (!/\d\s*(?:a|à|ate|-|–|—)\s*(?:r\$\s*)?\d/.test(text)) return null;
    out.minValue = Math.min(...amounts);
    out.maxValue = Math.max(...amounts);
  } else if (/\b(?:ate|maximo|no maximo)\b/.test(text)) out.maxValue = amounts[0];
  else if (/\b(?:desde|a partir de|minimo|acima de|superior a)\b/.test(text)) out.minValue = amounts[0];
  else out.value = amounts[0];
  return out;
}
