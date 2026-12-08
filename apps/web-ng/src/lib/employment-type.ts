/**
 * employmentType del JobPosting JSON-LD (Google Jobs). Modulo puro, senza alias «@/».
 * Test: employment-type.test.ts.
 *
 * Fonti del testo: contratto + titolo (valgono tutte le regole) e inizio della descrizione
 * (solo formule inequivocabili: «collaborazione», «stage»... compaiono spesso in frasi che non
 * descrivono il rapporto di lavoro). Se non c'e' nessuna indicazione restituisce undefined
 * e il chiamante usa OTHER. «Turni» da solo non e' un tipo di rapporto: non produce nulla.
 */

const DESCRIPTION_HEAD = 400;

export type EmploymentTypeInput = {
  contract?: string | null;
  title?: string | null;
  description?: string | null;
};

type EmploymentType = "FULL_TIME" | "PART_TIME" | "TEMPORARY" | "CONTRACTOR" | "INTERN" | "PER_DIEM";

function fold(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’‘]/g, "'")
    .toLowerCase();
}

const RULES: { type: EmploymentType; strong: RegExp; weak?: RegExp }[] = [
  {
    type: "CONTRACTOR",
    strong:
      /libero profession|libera profession|partita iva|\bp\.? ?iva\b|consulenza|co\.?\s?co\.?\s?co\b|collaborazione|freelanc|incarico professionale|lavoro autonomo|prestazione (?:d'opera|occasionale)/,
    weak: /libero profession|libera profession|partita iva|co\.?\s?co\.?\s?co\b|contratto di collaborazione|incarico professionale|prestazione d'opera/,
  },
  {
    type: "INTERN",
    strong: /tirocini|\bstage\b|\bstagista|internship|apprendistato|\bborsa (?:lavoro|di studio)/,
    weak: /\bstage\b|\btirocinio\b|\btirocinante\b|apprendistato/,
  },
  {
    type: "TEMPORARY",
    strong:
      /(?<!in)determinat|a termine|supplenz|sostituzion|maternit|stagional|interinale|somministrazione|incarico annuale|borsa di ricerca|assegno di ricerca/,
    weak: /tempo determinato|a termine|supplenz|sostituzione di|maternit|borsa di ricerca|assegno di ricerca/,
  },
  { type: "PER_DIEM", strong: /\bguardi[ae]\b|\ba chiamata\b|\bad ore\b|\ba ore\b|\boccasionale\b/ },
  {
    type: "PART_TIME",
    strong: /part[ -]?time|tempo parziale|orario ridotto/,
    weak: /part[ -]?time|tempo parziale|orario ridotto/,
  },
  {
    type: "FULL_TIME",
    strong: /tempo pieno|full[ -]?time|indeterminat|\b(?:di|in) ruolo\b/,
    weak: /tempo pieno|full[ -]?time|tempo indeterminato|\b(?:di|in) ruolo\b/,
  },
];

/** Ore settimanali dichiarate («18 ore settimanali», «38 ore/settimana»). */
function weeklyHours(text: string): number | null {
  const m = text.match(/(\d{1,2})\s*ore\s*(?:settimanali|\/\s*settimana|a settimana|alla settimana)/);
  return m ? Number(m[1]) : null;
}

/** employmentType (stringa o array) per il JSON-LD; undefined se non si capisce. */
export function mapEmploymentType(input: EmploymentTypeInput): string | string[] | undefined {
  const strong = fold(`${input.contract ?? ""}\n${input.title ?? ""}`).replace(/\bnon (?:di|in) ruolo\b/g, " ");
  const head = fold((input.description ?? "").slice(0, DESCRIPTION_HEAD)).replace(/\bnon (?:di|in) ruolo\b/g, " ");
  const all = `${strong}\n${head}`;
  const types = new Set<EmploymentType>();
  for (const rule of RULES) {
    if (rule.strong.test(strong) || (rule.weak && rule.weak.test(all))) types.add(rule.type);
  }
  const hours = weeklyHours(all);
  if (hours != null) {
    if (hours <= 30) types.add("PART_TIME");
    else if (hours >= 35) types.add("FULL_TIME");
  }
  if (types.has("PART_TIME")) types.delete("FULL_TIME");
  // «indeterminato» / «di ruolo» contraddicono un incarico a termine: il FULL_TIME resta solo se
  // il testo dice esplicitamente tempo pieno / full-time / 35+ ore.
  if (types.has("TEMPORARY") && types.has("FULL_TIME") && !(/tempo pieno|full[ -]?time/.test(all) || (hours != null && hours >= 35))) {
    types.delete("FULL_TIME");
  }
  // Tirocinio/stage: il tipo e' INTERN; le parole «collaborazione», «tempo pieno»... del testo non lo cambiano.
  if (types.has("INTERN")) {
    for (const t of ["CONTRACTOR", "FULL_TIME", "PER_DIEM", "TEMPORARY"] as const) types.delete(t);
  }
  if (types.size === 0) return undefined;
  const list = [...types];
  return list.length === 1 ? list[0] : list;
}
