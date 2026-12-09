import type { Career } from "@/lib/salary-tables";

/**
 * Salários de 2027 (25s, 09/12/2026): o que já está decidido, enquanto a TRU de 2027 não é publicada.
 *  - Acordo Plurianual de Valorização 2026–2029 (assinado a 21/01/2026, Governo, FESAP e Frente Sindical):
 *    em 2027, 60,52 € ou um mínimo de 2,30% (o que for maior); BRAP 934,99 € → 995,51 €.
 *  - Enfermagem: DL 111/2024, art. 4.º, n.º 2, c) e anexo IV — em 1/1/2027 todas as posições sobem 2 níveis da TRU.
 * Os valores de 2027 são estimativas: nível de 2027 × (valor de 2026 + max(60,52 €; 2,30%)). Os oficiais saem no
 * decreto-lei de atualização da TRU (o de 2026 foi o DL 29-A/2026, de 30 de janeiro). Funções puras.
 */
/** Data em que verificámos as fontes de 2027. */
export const SALARY_2027_CHECKED_AT = "2026-12-09";
export const RAISE_2027_MIN = 60.52;
export const RAISE_2027_PCT = 0.023;
export const BRAP_2026 = 934.99;
export const BRAP_2027 = 995.51;

export const SOURCE_ACORDO_2026_2029 = {
  label: "Governo — Acordo Plurianual de Valorização dos Trabalhadores da Administração Pública 2026-2029",
  url: "https://portugal.gov.pt/gc25/comunicacao/comunicados/governo-assina-novo-acordo-plurianual-de-valorizacao-dos-trabalhadores-da-administracao-publica-2026-2029",
  date: "2026-01-21",
};
export const SOURCE_DL_111_2024 = {
  label: "Decreto-Lei n.º 111/2024 — tabela da carreira de enfermagem a partir de 1/1/2027 (anexo IV)",
  url: "https://files.diariodarepublica.pt/1s/2024/12/24600/0001200016.pdf",
  date: "2024-12-19",
};

/** TRU 2026 (SRAP 2026 da DGAEP, atualizada pelo DL 29-A/2026): nível → €. Níveis 1–4 ficam abaixo da BRAP. */
const TRU_2026_FROM_5 = [
  934.99, 983.0, 1035.63, 1074.56, 1130.72, 1183.35, 1236.0, 1288.62, 1341.25, 1393.88, 1446.51, 1499.15, 1551.78,
  1604.41, 1657.04, 1709.68, 1762.31, 1814.94, 1867.57, 1920.2, 1974.41, 2028.62, 2082.84, 2137.05, 2191.27, 2245.48,
  2299.69, 2353.9, 2408.11, 2462.31, 2516.53, 2570.73, 2624.97, 2679.17, 2734.36, 2790.67, 2847.25, 2904.18, 2961.89,
  3019.58, 3077.29, 3134.97, 3192.67, 3250.36, 3308.07, 3365.77, 3423.48, 3481.16, 3538.86, 3596.57, 3654.25, 3711.96,
  3769.65, 3827.36, 3885.06, 3942.76, 4000.45, 4058.13, 4115.88, 4173.55, 4231.26, 4288.94, 4346.65, 4404.35, 4462.07,
  4519.75, 4577.45, 4635.14, 4692.84, 4750.54, 4808.22, 4865.94, 4923.63, 4981.34, 5039.03, 5096.74, 5154.43, 5212.13,
  5269.84, 5327.53, 5385.23, 5442.93, 5500.62, 5558.33, 5616.03, 5673.73, 5731.41, 5789.12, 5846.81, 5904.52, 5962.22,
  6019.92, 6077.61, 6135.33, 6193.02, 6250.71, 6308.41, 6366.1, 6423.82, 6481.51, 6539.21, 6596.9, 6654.59, 6712.31,
  6770.01, 6827.7, 6885.39, 6943.08, 7000.8, 7058.49, 7116.2,
];

export function tru2026(level: number): number | null {
  return TRU_2026_FROM_5[level - 5] ?? null;
}

/** Valor de 2026 + 60,52 € ou 2,30% (o maior), arredondado ao cêntimo. */
export function raise2027(gross2026: number): number {
  return Math.round((gross2026 + Math.max(RAISE_2027_MIN, gross2026 * RAISE_2027_PCT)) * 100) / 100;
}

/** Níveis que a carreira sobe em 1/1/2027 por lei já publicada. */
const LEVEL_SHIFT_2027: Record<string, { levels: number; source: typeof SOURCE_DL_111_2024 }> = {
  enfermeiro: { levels: 2, source: SOURCE_DL_111_2024 },
};

export type Position2027 = { position: number; level2026: number; level2027: number; gross2026: number; estimate2027: number };
export type Career2027 = {
  levelShift: number;
  sources: { label: string; url: string; date?: string }[];
  categories: { name: string; positions: Position2027[] }[];
};

/** Estimativa de 2027 por posição; null nas carreiras por escalões/índices (sem TRU). */
export function career2027(career: Career): Career2027 | null {
  if (career.scale === "escalao") return null;
  const shift = LEVEL_SHIFT_2027[career.slug];
  const levelShift = shift?.levels ?? 0;
  const categories = career.categories.map((category) => ({
    name: category.name,
    positions: category.positions.map((p) => {
      const level2027 = p.level + levelShift;
      const base = levelShift ? (tru2026(level2027) ?? p.gross) : p.gross;
      return { position: p.position, level2026: p.level, level2027, gross2026: p.gross, estimate2027: raise2027(base) };
    }),
  }));
  return {
    levelShift,
    sources: [SOURCE_ACORDO_2026_2029, ...(shift ? [shift.source] : [])],
    categories,
  };
}
