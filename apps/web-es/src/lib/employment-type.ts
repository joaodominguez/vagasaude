/**
 * employmentType del JobPosting (Google Jobs) a partir del contrato, del título y del inicio de la
 * descripción. Funciones puras, sin alias «@/» (probables con node:test).
 *
 * El campo de contrato de la fuente manda: si dice algo, solo se usa él. Si no («Contrato»,
 * «Turnos», vacío), se mira el título y el inicio de la descripción, pero solo con fórmulas
 * inequívocas (palabras sueltas como «temporal» o «sustitución» aparecen en frases que no
 * describen la relación laboral). Sin señal fiable devuelve `undefined` y el llamador usa OTHER.
 */

export type EmploymentType =
  | "FULL_TIME"
  | "PART_TIME"
  | "TEMPORARY"
  | "CONTRACTOR"
  | "INTERN"
  | "VOLUNTEER"
  | "PER_DIEM";

const DESCRIPTION_HEAD = 400;

function fold(text: string) {
  return text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

type Rule = { type: EmploymentType; contract: RegExp; text: RegExp };

const RULES: Rule[] = [
  {
    type: "CONTRACTOR",
    contract: /autonom[oa]|prestacion de servicios|freelanc|\bfactura\b|colaboracion mercantil/,
    text: /\bautonom[oa]s?\b|prestacion de servicios|freelanc|colaboracion mercantil/,
  },
  {
    type: "INTERN",
    contract: /practicas|\bbeca\b|becari[oa]|internship/,
    text: /practicas (?:profesionales|curriculares|no laborales|formativas)|\bbecari[oa]s?\b|\binternship/,
  },
  { type: "VOLUNTEER", contract: /voluntari[oa]/, text: /\bvoluntari(?:ado|o|a|os|as)\b/ },
  {
    type: "TEMPORARY",
    contract: /temporal|interin|eventual|obra y servicio|sustitu|suplenci|duracion determinada|\bverano\b|refuerzo/,
    text: /contrato (?:temporal|eventual|de interinidad|de sustitucion|por obra)|duracion determinada|interinidad|suplencia|sustitucion por|baja (?:medica|maternal)/,
  },
  { type: "PER_DIEM", contract: /\bguardias?\b|\bpor horas\b/, text: /\bguardias? (?:de |medicas?)|\bpor horas\b/ },
  {
    type: "PART_TIME",
    contract: /media jornada|jornada parcial|tiempo parcial|part[ -]?time|jornada reducida/,
    text: /media jornada|jornada parcial|tiempo parcial|part[ -]?time|jornada reducida/,
  },
  {
    type: "FULL_TIME",
    contract: /jornada completa|tiempo completo|full[ -]?time|indefinid|\bfijo\b|fijo discontinuo|plaza en propiedad|personal fijo/,
    text: /jornada completa|tiempo completo|full[ -]?time|contrato indefinido|plaza en propiedad|personal (?:estatutario )?fijo/,
  },
];

/** Horas semanales dichas en el texto («20 horas semanales», «35h/semana»). */
function weeklyHours(text: string): number | null {
  const m = text.match(/\b(\d{1,2})\s*(?:h|horas)\s*(?:\/\s*|a la |por |-\s*)?(?:semanales|semana)\b/);
  return m ? Number(m[1]) : null;
}

function collect(text: string, field: "contract" | "text"): Set<EmploymentType> {
  const types = new Set<EmploymentType>();
  for (const rule of RULES) if (rule[field].test(text)) types.add(rule.type);
  const hours = weeklyHours(text);
  if (hours !== null && hours < 30) types.add("PART_TIME");
  if (hours !== null && hours >= 35) types.add("FULL_TIME");
  if (types.has("PART_TIME")) types.delete("FULL_TIME");
  return types;
}

function toResult(types: Set<EmploymentType>): EmploymentType | EmploymentType[] | undefined {
  if (types.size === 0) return undefined;
  const list = [...types];
  return list.length === 1 ? list[0] : list;
}

export type EmploymentTypeInput = {
  contract?: string | null;
  title?: string | null;
  description?: string | null;
};

/** employmentType (cadena o lista) para el JSON-LD; `undefined` si no hay señal fiable. */
export function mapEmploymentType(
  input: EmploymentTypeInput | string | null | undefined,
): EmploymentType | EmploymentType[] | undefined {
  const { contract, title, description } =
    typeof input === "string" || input == null ? { contract: input } : input;
  const fromContract = collect(fold(contract ?? ""), "contract");
  if (fromContract.size > 0) return toResult(fromContract);
  const snippet = fold(`${title ?? ""}\n${(description ?? "").slice(0, DESCRIPTION_HEAD)}`);
  return toResult(collect(snippet, "text"));
}
