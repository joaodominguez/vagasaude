/**
 * Tabuladores salariales del personal de salud del IMSS (México).
 *
 * Solo se publican cifras con fuente periodística verificada (abrimos ambos artículos el 20/11/2026):
 * - N+ (13/10/2026) y Expansión (14/10/2026): tabulador IMSS vigente hasta el 15/10/2026 y
 *   actualización del 2,9 % desde el 16/10/2026 (los sindicatos pedían 10 %).
 * Son sueldos TABULARES mensuales, base, jornada de 8 h, SIN prestaciones del Contrato Colectivo de Trabajo
 * IMSS-SNTSS. La compensación total es bastante mayor (estimaciones de prensa: 20.000-30.000 MXN médico,
 * 11.000-25.000 MXN enfermería; no verificado, no se publica como cifra).
 * Las cifras marcadas «estimación» son nuestro cálculo (tabulador anterior × 1,029), no un dato de la fuente.
 * Pendiente de fuente oficial: CCT IMSS-SNTSS 2025-2027 y reposipot.imss.gob.mx; tabulador de la SSA no localizado.
 *
 * No se incluyen cálculos de ISR ni cuotas obreras: no hay tabla verificada.
 */

export const SALARY_YEAR = 2026;

/** Fecha de la última verificación de las fuentes (se muestra bajo la tabla y en el JSON-LD). */
export const SALARY_CHECKED_AT = "2026-12-14";
/** Primera publicación de las páginas de salarios del MX. */
export const SALARY_PUBLISHED_AT = "2026-12-14";

/** «2026-01-05» → «05/01/2026». */
export function formatDateES(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

/** Fuente de una tabla: `date` = publicación (o entrada en vigor si `dateKind` = "vigor"). */
export type SalarySource = { label: string; url: string; date?: string; dateKind?: "vigor" };

export const SALARY_SOURCES = {
  nmas: {
    label: "N+ — Tabulador de sueldos del IMSS (13/10/2026)",
    url: "https://www.nmas.com.mx/sociedad/cuanto-gana-medico-y-enfermero-imss-2026-tabulador-sueldos-personal-de-salud/",
    date: "2026-10-13",
  },
  expansion: {
    label: "Expansión — Aumento salarial IMSS 2,9 % (14/10/2026)",
    url: "https://politica.expansion.mx/mexico/2026/10/14/cuanto-ganan-trabajadores-base-imss-sueldos-detras-protestas",
    date: "2026-10-14",
  },
} as const satisfies Record<string, SalarySource>;

type SourceKey = keyof typeof SALARY_SOURCES;

/** Una categoría del tabulador IMSS. Importes en MXN al mes. */
export type PayRow = {
  /** Categoría del tabulador. */
  service: string;
  year: number;
  /** Sueldo tabular hasta el 15/10/2026. */
  previous: number;
  /** Sueldo tabular desde el 16/10/2026. */
  current: number;
  /** true si `current` es nuestra estimación (anterior × 1,029) y no una cifra de la fuente. */
  currentEstimated: boolean;
  source: SourceKey[];
  note?: string;
};

export type PayTable = { name: string; rows: PayRow[] };

export type Career = {
  slug: string;
  /** "enfermera/o" (en medio de frase). */
  label: string;
  careerName: string;
  /** Profesión de la taxonomía del sitio (landing de vacantes). */
  profession: string;
  intro: string;
  tables: PayTable[];
};

const SRC: SourceKey[] = ["nmas", "expansion"];

function row(service: string, previous: number, current: number, estimated = false, note?: string): PayRow {
  return { service, year: 2026, previous, current, currentEstimated: estimated, source: SRC, note };
}

const estimate = (previous: number) => Math.round(previous * 1.029);

export const CAREERS: Career[] = [
  {
    slug: "enfermera",
    label: "enfermera/o",
    careerName: "Enfermería (IMSS)",
    profession: "Enfermería",
    intro:
      "Sueldos tabulares mensuales del personal de enfermería del IMSS (base, jornada de 8 horas, sin prestaciones). Otras instituciones (IMSS-Bienestar, ISSSTE, secretarías estatales y hospitales privados) tienen sus propias tablas.",
    tables: [
      {
        name: "Tabulador IMSS, personal de enfermería (MXN al mes)",
        rows: [
          row("Enfermera general", 7381.12, 7595, true, "Importe desde el 16/10/2026: estimación nuestra (+2,9 %); las fuentes no lo publican."),
          row("Enfermera general clínica", 7898.3, estimate(7898.3), true, "Importe desde el 16/10/2026: estimación nuestra (+2,9 %)."),
          row("Enfermera especialista", 8415.48, estimate(8415.48), true, "Importe desde el 16/10/2026: estimación nuestra (+2,9 %)."),
          row("Enfermera jefe de piso", 10242.12, 10539),
        ],
      },
    ],
  },
  {
    slug: "medico",
    label: "médico/a",
    careerName: "Medicina (IMSS)",
    profession: "Medicina",
    intro:
      "Sueldos tabulares mensuales del personal médico del IMSS (base, jornada de 8 horas, sin prestaciones). La compensación total con las prestaciones del contrato colectivo es mayor; no publicamos una cifra total porque no tenemos fuente verificada.",
    tables: [
      {
        name: "Tabulador IMSS, personal médico (MXN al mes)",
        rows: [
          row("Médico general", 9751.8, 10034),
          row("Médico familiar / no familiar", 12844.2, 13216),
        ],
      },
    ],
  },
];

export function careerFromSlug(slug: string) {
  return CAREERS.find((career) => career.slug === slug) ?? null;
}

export function careerForProfession(profession: string | null) {
  if (!profession) return null;
  return CAREERS.find((career) => career.profession === profession) ?? null;
}

function allRows(career: Career) {
  return career.tables.flatMap((t) => t.rows);
}

/** Rango mensual (MXN) del tabulador vigente. */
export function careerRange(career: Career) {
  const all = allRows(career).map((r) => r.current);
  return { min: Math.min(...all), max: Math.max(...all) };
}

/** Fila de entrada (importe vigente más bajo). */
export function careerEntry(career: Career) {
  const row = allRows(career).reduce((a, b) => (a.current <= b.current ? a : b));
  return { row, annual: row.current * 12, monthlyEquivalent: row.current };
}

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MXN0 = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });

export function formatMxn(value: number) {
  return MXN.format(value);
}

export function formatMxnRound(value: number) {
  return MXN0.format(value);
}

// Alias con los nombres del código base (otros archivos los importan).
export const formatEur = formatMxn;
export const formatEurRound = formatMxnRound;
