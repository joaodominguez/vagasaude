/**
 * employmentType (schema.org JobPosting) e teletrabalho a partir do contrato, do título e do início
 * da descrição. Sem imports (testável com node:test). Nunca devolve OTHER: sem sinal fiável,
 * devolve undefined e o campo é omitido do JSON-LD.
 */

export type EmploymentType =
  | "FULL_TIME"
  | "PART_TIME"
  | "TEMPORARY"
  | "CONTRACTOR"
  | "INTERN"
  | "VOLUNTEER"
  | "PER_DIEM";

function fold(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** Quantos caracteres da descrição contam (o início resume o cargo; o resto traz benefícios, etc.). */
const DESCRIPTION_HEAD = 400;

const RE = {
  contractor: /prestacao de servicos?|recibos? verdes?|\bpj\b|pessoa juridica|autonom[oa]|freelanc|\bmei\b/,
  contractorText: /prestacao de servicos?|pessoa juridica|\bpj\b/,
  intern: /\bestagi(?:o|aria|ario|arios)\b|\bestagiari[oa]s?\b|internship|jovem aprendiz|menor aprendiz|aprendizagem profissional/,
  volunteer: /voluntari[oa]s?/,
  temporary:
    /termo (?:certo|incerto)|a termo|temporari[oa]|\bpss\b|processo seletivo simplificado|contrato por (?:tempo|prazo) determinado|(?:tempo|prazo) determinado|substitui[cç]?|professor substituto|\bsubstituto\b|\bsubstituta\b/,
  perDiem: /plantao|plantonista/,
  partTime: /tempo parcial|part[ -]?time|meio periodo|meio expediente/,
  fullTime:
    /tempo (?:inteiro|completo|integral)|full[ -]?time|\bclt\b|carteira assinada|sem termo|tempo indeterminado|definitiv|\bctfp\b|\befetiv[oa]s?\b|estatutari[oa]|concurso publico|\b(?:3[5-9]|4[0-4])\s*(?:h\b|hs\b|horas)/,
  /** Horas semanais curtas: «20h semanais», «20 horas/semana». */
  shortHours: /\b(?:1\d|2[0-5])\s*(?:h\b|hs\b|horas)\s*(?:semanais|por semana|\/\s*sem)/,
};

function collect(text: string, contractOnly: boolean): Set<EmploymentType> {
  const types = new Set<EmploymentType>();
  // No texto livre só fórmulas inequívocas: «autônomo», «MEI» e «voluntário» aparecem em frases que não descrevem o vínculo.
  if ((contractOnly ? RE.contractor : RE.contractorText).test(text)) types.add("CONTRACTOR");
  // «estágio probatório» é de servidor efetivo, não estágio.
  if (RE.intern.test(text.replace(/estagio probatorio/g, ""))) types.add("INTERN");
  if (contractOnly && RE.volunteer.test(text)) types.add("VOLUNTEER");
  if (RE.temporary.test(text)) types.add("TEMPORARY");
  // «Plantão» no texto livre descreve a escala (ex.: CLT 12x36), não pagamento por plantão: só conta no campo de contrato.
  if (contractOnly && RE.perDiem.test(text)) types.add("PER_DIEM");
  if (RE.partTime.test(text) || RE.shortHours.test(text)) types.add("PART_TIME");
  // No campo de contrato, «20 horas» sozinho já é carga horária.
  if (contractOnly && /\b(?:1\d|2[0-5])\s*(?:h\b|hs\b|horas)/.test(text)) types.add("PART_TIME");
  if (RE.fullTime.test(text) && !types.has("PART_TIME")) types.add("FULL_TIME");
  return types;
}

function toResult(types: Set<EmploymentType>): EmploymentType | EmploymentType[] | undefined {
  if (types.size === 0) return undefined;
  const list = [...types];
  return list.length === 1 ? list[0] : list;
}

/**
 * Primeiro o campo de contrato da fonte; se não disser nada («Contrato», vazio), título + início da
 * descrição. Vários valores possíveis («TEMPORARY» + «FULL_TIME»). Sem sinal: undefined.
 */
export function mapEmploymentType(
  contract: string | null | undefined,
  title?: string | null,
  description?: string | null,
): EmploymentType | EmploymentType[] | undefined {
  const fromContract = collect(fold(contract ?? ""), true);
  if (fromContract.size > 0) return toResult(fromContract);
  const snippet = fold(`${title ?? ""}\n${(description ?? "").slice(0, DESCRIPTION_HEAD)}`);
  return toResult(collect(snippet, false));
}
