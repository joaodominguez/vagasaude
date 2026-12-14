/**
 * Referencias indicativas de sueldo para profesiones de salud en México.
 *
 * Solo hay referencia verificada para Enfermería y Medicina: el tabulador del IMSS (sueldo tabular mensual,
 * base, jornada de 8 h, SIN prestaciones), con las cifras de N+ (13/10/2026) y Expansión (14/10/2026) y la
 * actualización del 2,9 % desde el 16/10/2026 (ver salary-tables.ts). El resto de roles devuelve null: no se
 * inventan cifras. Importes en MXN al mes (nombres `formatEuro*` conservados del código base: formatean MXN).
 *
 * No sustituye el salario anunciado en la vacante; en el sector privado el salario real puede diferir.
 */

export type SalaryBenchmark = {
  /** Etiqueta de la función usada en la referencia. */
  label: string;
  /** Punto medio entre `low` y `high` (MXN / mes). */
  average: number;
  low: number;
  high: number;
  /** "range" = rango entre categorías del tabulador; "floor" = mínimo del tabulador. */
  kind: "range" | "floor";
  source: string;
};

const SRC =
  "Tabulador del IMSS (N+ 13/10/2026 y Expansión 14/10/2026), sueldo tabular mensual sin prestaciones, con la actualización del 2,9 % del 16/10/2026 (los importes de enfermería general, clínica y especialista son estimación nuestra).";
const PRIVATE_NOTE = " En el sector privado el salario real puede diferir de las tablas públicas.";
const DISCLAIMER = " No es el salario de esta vacante.";

type Figures = { label: string; low: number; high: number };

const ENFERMERIA: Figures = { label: "Enfermería (IMSS, de enfermera general a jefe de piso)", low: 7595, high: 10539 };
const MEDICINA: Figures = { label: "Medicina (IMSS, de médico general a médico familiar)", low: 10034, high: 13216 };

const BY_PROFESSION: Record<string, Figures> = {
  Enfermería: ENFERMERIA,
  Medicina: MEDICINA,
};

function norm(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatEuro(value: number) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatEuroRange(low: number, high: number) {
  return `${formatEuro(low)} – ${formatEuro(high)}`;
}

/** null cuando no hay referencia verificada para esa función (ver cabecera del archivo). */
export function getSalaryBenchmark(
  profession: string,
  title?: string | null,
  sector?: string | null,
): SalaryBenchmark | null {
  const f = BY_PROFESSION[profession];
  if (!f) return null;
  const blob = norm(`${title || ""}`);
  // Residentes, internos y pasantes: el tabulador no aplica.
  if (/residente|interno|pasante|servicio social|becari/.test(blob)) return null;
  const key = norm(sector || "");
  const isPrivateLike = key.includes("privado") || key.includes("concertado");
  return {
    label: f.label,
    average: Math.round((f.low + f.high) / 2),
    low: f.low,
    high: f.high,
    kind: "range",
    source: SRC + (isPrivateLike ? PRIVATE_NOTE : "") + DISCLAIMER,
  };
}
