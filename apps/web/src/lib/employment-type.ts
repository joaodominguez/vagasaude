/**
 * employmentType do JobPosting a partir do contrato, do título e do início da
 * descrição. Funções puras, sem aliases «@/» (testáveis com node:test).
 */

/** Quanto da descrição se lê (o início diz o regime; mais para baixo há requisitos e ruído). */
const DESCRIPTION_HEAD = 400;

function fold(text: string) {
  return text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Horas semanais ditas no texto («20 horas semanais», «35h/semana»), ou null. */
function weeklyHours(text: string): number | null {
  const m = text.match(/\b(\d{1,2})\s*(?:h|horas)\s*(?:\/\s*|por\s+|-\s*)?(?:semanais|semana)\b/);
  return m ? Number(m[1]) : null;
}

export type EmploymentTypeInput = {
  contract?: string | null;
  title?: string | null;
  description?: string | null;
};

/**
 * Tipos de emprego do JobPosting. Devolve `undefined` quando nada se sabe (o campo deve ser
 * omitido, nunca «OTHER»; o chamador usa OTHER só nesse caso); uma string se só houver um tipo, ou uma lista.
 */
export function mapEmploymentType(
  input: EmploymentTypeInput | string | null | undefined,
): string | string[] | undefined {
  const { contract, title, description } =
    typeof input === "string" || input == null ? { contract: input } : input;
  const text = fold(
    [contract ?? "", title ?? "", (description ?? "").slice(0, DESCRIPTION_HEAD)].join(" \n "),
  );
  const types = new Set<string>();
  if (/prestacao de servicos|recibos? verdes?|\bpj\b|freelanc|trabalho independente|formador(?:a|es|as)? externo/.test(text)) {
    types.add("CONTRACTOR");
  }
  if (/\bestagi(?:o|a|os|as|ario|aria)\b|\binternship/.test(text)) types.add("INTERN");
  if (/\bvoluntari(?:ado|o|a|os|as)\b|\bvolunteer/.test(text)) types.add("VOLUNTEER");
  if (/termo (?:certo|incerto)|\ba termo\b|temporari|\bpss\b|substitui|substitut|sazonal|\bferias\b/.test(text)) {
    types.add("TEMPORARY");
  }
  if (/plantao|plantonista/.test(text)) types.add("PER_DIEM");
  const hours = weeklyHours(text);
  if (/tempo parcial|part[ -]?time|meio periodo|meio tempo/.test(text) || (hours !== null && hours < 30)) {
    types.add("PART_TIME");
  }
  if (
    !types.has("PART_TIME") &&
    (/tempo (?:inteiro|completo|integral)|full[ -]?time|\bclt\b|sem termo|tempo indeterminado|definitiv|\bctfp\b|\b3[5-9] horas|\b40 horas/.test(text) ||
      (hours !== null && hours >= 35))
  ) {
    types.add("FULL_TIME");
  }
  if (types.size === 0) return undefined;
  const list = [...types];
  return list.length === 1 ? list[0] : list;
}
