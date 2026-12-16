/**
 * Paros, huelgas y movilizaciones del sector salud en México: lista curada para /huelgas.
 *
 * Reglas (no relajar):
 * - Solo hechos leídos en un comunicado sindical o en una nota de prensa con fecha; cada elemento conserva sus fuentes.
 * - `lastConfirmed` es la fecha de la nota más reciente que confirma el estado. Si no encontramos nada más nuevo,
 *   la página lo dice en lugar de suponer que el paro sigue o terminó.
 * - Se revisa cada semana y en las fechas de `nextCheck`.
 */

export type StrikeStatus =
  | "ongoing"
  | "warning-strike"
  | "announced"
  | "protest"
  | "averted"
  | "suspended"
  | "ended";

export type StrikeSource = { label: string; url: string; published: string };

export type Strike = {
  id: string;
  union: string;
  unionFull: string;
  status: StrikeStatus;
  /** A quién afecta, en palabras simples. */
  scope: string;
  /** Fecha ISO de inicio (o del anuncio). */
  start: string;
  /** Fecha ISO de fin, suspensión o vencimiento. */
  end?: string;
  /** Fecha de la nota más reciente que confirma el estado. */
  lastConfirmed: string;
  /** Fecha ISO en la que volveremos a revisar. */
  nextCheck?: string;
  summary: string;
  demands: string;
  sources: StrikeSource[];
  /** Guía propia sobre el tema, si existe. */
  guide?: { href: string; label: string };
};

export type PastStrike = {
  id: string;
  period: string;
  union: string;
  what: string;
  sources: StrikeSource[];
};

export const STRIKES_PUBLISHED_AT = "2026-12-16";
export const STRIKES_CHECKED_AT = "2026-12-16";

export const STATUS_LABEL: Record<StrikeStatus, string> = {
  ongoing: "En paro",
  "warning-strike": "Paro de advertencia",
  announced: "Paro anunciado",
  protest: "Movilización sin paro",
  averted: "Evitado por ahora",
  suspended: "Suspendido",
  ended: "Terminado",
};

/** Orden en la página: primero lo que afecta a la atención ahora. */
const STATUS_ORDER: Record<StrikeStatus, number> = {
  ongoing: 0,
  "warning-strike": 1,
  announced: 2,
  protest: 3,
  averted: 4,
  suspended: 5,
  ended: 6,
};

export const CURRENT_STRIKES: Strike[] = [
  {
    id: "imss-trabajadores-base",
    union: "Trabajadores de base del IMSS",
    unionFull: "Movimiento de trabajadores sindicalizados del IMSS (fuera de la dirigencia del SNTSS)",
    status: "protest",
    scope: "Personal sindicalizado del IMSS: médicos, enfermería, camilleros, trabajo social y administrativos.",
    start: "2026-10-13",
    lastConfirmed: "2026-11-24",
    summary:
      "El 13 y 14 de octubre de 2026 hubo protestas de trabajadores del IMSS en casi todos los estados, con una megamarcha de unas 7,000 personas en la Ciudad de México. El 24 de noviembre anunciaron nuevas marchas en la Ciudad de México y Toluca para exigir un informe del plan de 12 acciones para el IMSS. Son marchas y asambleas; no se ha convocado un paro de labores.",
    demands:
      "Aumento salarial del 10% (rechazan el 2.9% más 3.9% en prestaciones), abasto de medicamentos e insumos, más personal y un informe detallado del plan de 12 acciones; sin respuesta en 15 días, pedirán la intervención de la Secretaría Anticorrupción y Buen Gobierno.",
    sources: [
      {
        label: "Mexico News Daily: IMSS workers protest nationwide over pay, shortages and staffing",
        url: "https://mexiconewsdaily.com/news/imss-workers-protest-nationwide/",
        published: "2026-10-14",
      },
      {
        label: "El Universal: Trabajadores del IMSS anuncian marchas en CDMX y Toluca",
        url: "https://www.eluniversal.com.mx/nacion/trabajadores-del-imss-anuncian-marchas-en-cdmx-y-toluca-acusan-incumplimiento-del-gobierno-federal-en-demandas/",
        published: "2026-11-24",
      },
    ],
  },
];

export const PAST_STRIKES_2026: PastStrike[] = [
  {
    id: "imss-protestas-octubre",
    period: "13 y 14 oct 2026",
    union: "Trabajadores del IMSS",
    what:
      "Protestas en casi todos los estados (Monterrey, Guadalajara, Tijuana, León, Mérida, entre otros) y megamarcha en la Ciudad de México contra un aumento del 2.9%; piden el 10%. Fueron protestas, no un paro.",
    sources: [
      {
        label: "Mexico News Daily: IMSS workers protest nationwide over pay, shortages and staffing",
        url: "https://mexiconewsdaily.com/news/imss-workers-protest-nationwide/",
        published: "2026-10-14",
      },
    ],
  },
  {
    id: "hgm-residentes-septiembre",
    period: "Sep 2026",
    union: "Residentes del Hospital General de México",
    what:
      "Tras un brote de gastroenteritis informado el 3 de septiembre, los médicos residentes se manifestaron sobre la avenida Cuauhtémoc y amenazaron con un paro. La Secretaría de Salud acordó con su comité reembolsos a pacientes y mejoras en el servicio de alimentación.",
    sources: [
      {
        label: "El Financiero: Hospital General de México acuerda reembolsos y mejoras con médicos residentes",
        url: "https://www.elfinanciero.com.mx/cdmx/2026/09/07/hospital-general-de-mexico-acuerda-reembolsos-y-mejoras-con-medicos-residentes-tras-brote-de-salmonela/",
        published: "2026-09-08",
      },
    ],
  },
  {
    id: "himfg-residentes-mayo",
    period: "Desde 25 may 2026",
    union: "Residentes del Hospital Infantil de México",
    what:
      "Los médicos residentes del Hospital Infantil de México «Federico Gómez» se declararon en asamblea permanente y paro de actividades no críticas desde el 25 de mayo, por denuncias de acoso sexual y laboral; las áreas críticas siguieron activas.",
    sources: [
      {
        label: "Infobae: Médicos residentes del Hospital Infantil de México entran en paro",
        url: "https://www.infobae.com/mexico/2026/05/26/medicos-residentes-del-hospital-infantil-de-mexico-forman-colectivo-y-entran-en-paro-tras-casos-de-acoso-sexual-y-laboral/",
        published: "2026-05-26",
      },
    ],
  },
];

export function sortStrikes(list: Strike[]): Strike[] {
  return [...list].sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.lastConfirmed.localeCompare(a.lastConfirmed),
  );
}

/**
 * ¿El paro mantiene a la gente sin trabajar en la fecha de revisión? Los paros indefinidos cuentan hasta que una nota
 * diga lo contrario; un paro de advertencia, solo durante sus días anunciados.
 */
export function isRunning(strike: Strike, checkedAt: string = STRIKES_CHECKED_AT): boolean {
  if (strike.status === "ongoing") return true;
  if (strike.status === "warning-strike") return !strike.end || strike.end >= checkedAt;
  return false;
}

/** Días entre la última nota que confirma el estado y la fecha de revisión. */
export function daysSinceConfirmed(strike: Strike, checkedAt: string = STRIKES_CHECKED_AT): number {
  const ms = Date.parse(`${checkedAt}T00:00:00Z`) - Date.parse(`${strike.lastConfirmed}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

export function formatStrikeDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} de ${MONTHS[m - 1]} de ${y}`;
}

export function monthYear(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} de ${y}`;
}

/** Todas las fuentes distintas, para la cita en JSON-LD. */
export function allStrikeSources(): StrikeSource[] {
  const seen = new Map<string, StrikeSource>();
  for (const item of [...CURRENT_STRIKES, ...PAST_STRIKES_2026]) {
    for (const source of item.sources) if (!seen.has(source.url)) seen.set(source.url, source);
  }
  return [...seen.values()];
}
