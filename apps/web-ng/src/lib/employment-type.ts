/**
 * employmentType of the JobPosting JSON-LD (Google Jobs). Pure module, no "@/" aliases.
 * Tests: employment-type.test.ts.
 *
 * Text sources: contract + title (all rules apply) and the start of the description (only
 * unambiguous phrases: "contract", "internship"... often appear in sentences that do not describe
 * the employment relationship). If there is no indication it returns undefined and the caller uses
 * OTHER. "Shifts" alone is not an employment type: it produces nothing.
 */

const DESCRIPTION_HEAD = 400;

export type EmploymentTypeInput = {
  contract?: string | null;
  title?: string | null;
  description?: string | null;
};

type EmploymentType = "FULL_TIME" | "PART_TIME" | "TEMPORARY" | "CONTRACTOR" | "INTERN" | "PER_DIEM" | "VOLUNTEER";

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
    strong: /\bconsultanc(?:y|ies)\b|\bfreelanc|\bindependent contractor|\bself[- ]employed|\bcontractor\b|\bretainer\b/,
    weak: /\bindependent contractor|\bself[- ]employed|\bconsultancy (?:contract|assignment)|\bretainer\b/,
  },
  {
    type: "INTERN",
    strong: /\bintern(?:ship)?s?\b|\btrainee|\bapprentice|\bhouse ?manship|\bhouse officer|\bnysc\b|\bresidency training\b/,
    weak: /\binternship\b|\bhouse ?manship\b|\bhouse officer\b|\bapprentice/,
  },
  {
    type: "VOLUNTEER",
    strong: /\bvolunteer(?:s|ing)?\b/,
  },
  {
    type: "TEMPORARY",
    strong: /fixed[- ]term|\bcontract\b|\btemporary\b|\bcasual\b|\bseasonal\b|\bshort[- ]term\b|maternity cover|\bsecondment\b|\bresearch (?:grant|fellowship)\b/,
    weak: /fixed[- ]term|\btemporary (?:position|post|role|contract)|maternity cover|\b(?:\d{1,2}|six|twelve)[- ]months? contract|\bresearch (?:grant|fellowship)\b/,
  },
  { type: "PER_DIEM", strong: /\blocum\b|\bper diem\b|\bsessional\b|\bshift basis\b|\bhourly[- ]paid\b/ },
  {
    type: "PART_TIME",
    strong: /part[ -]?time/,
    weak: /part[ -]?time/,
  },
  {
    type: "FULL_TIME",
    strong: /full[ -]?time|\bpermanent\b|\bindefinite\b|\bpensionable\b/,
    weak: /full[ -]?time|permanent (?:position|post|role|appointment|employment)|\bpensionable\b/,
  },
];

/** Declared weekly hours ("18 hours a week", "38 hours/week"). */
function weeklyHours(text: string): number | null {
  const m = text.match(/(\d{1,2})\s*hours?\s*(?:a|per|\/|each)\s*week/);
  return m ? Number(m[1]) : null;
}

/** employmentType (string or array) for the JSON-LD; undefined if unclear. */
export function mapEmploymentType(input: EmploymentTypeInput): string | string[] | undefined {
  const strong = fold(`${input.contract ?? ""}\n${input.title ?? ""}`);
  const head = fold((input.description ?? "").slice(0, DESCRIPTION_HEAD));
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
  // "permanent" contradicts a fixed-term appointment: FULL_TIME stays only if the text
  // explicitly says full-time or 35+ hours.
  if (types.has("TEMPORARY") && types.has("FULL_TIME") && !(/full[ -]?time/.test(all) || (hours != null && hours >= 35))) {
    types.delete("FULL_TIME");
  }
  // Internship/housemanship: the type is INTERN; words like "contract" or "full-time" in the text do not change it.
  if (types.has("INTERN")) {
    for (const t of ["CONTRACTOR", "FULL_TIME", "PER_DIEM", "TEMPORARY", "VOLUNTEER"] as const) types.delete(t);
  }
  if (types.size === 0) return undefined;
  const list = [...types];
  return list.length === 1 ? list[0] : list;
}
