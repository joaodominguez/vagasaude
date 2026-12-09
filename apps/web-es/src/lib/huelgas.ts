import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Huelgas en sanidad y educación en España, leídas de DATA_DIR/greves.json — escrito en el servidor por
 * scrapers-es/tools/huelgas_es.py a partir de las resoluciones de servicios mínimos publicadas en los boletines
 * oficiales (BOE, BOCM, BOJA, Generalitat Valenciana). Mismo esquema que Portugal/Italia, más region/sectors/source.
 */

export type StrikeStatus = "pre-aviso" | "a decorrer" | "confirmada" | "desconvocada" | "suspensa" | "decorreu";
export type StrikeSector = "sanidad" | "educacion";

export type Strike = {
  id: string;
  entity: string;
  period: string;
  scope: string;
  region: string;
  sectors: string[];
  kind?: string;
  ranges: [string, string][];
  start: string | null;
  end: string | null;
  openEnded: boolean;
  cancelled: boolean;
  published?: string;
  source?: string;
  status: StrikeStatus;
  url?: string;
  firstSeen: string;
  lastSeen: string;
};

export type StrikesFile = {
  source: string;
  sourceName: string;
  updatedAt: string;
  items: Strike[];
};

/** Sector del sitio: VacantesSalud → sanidad. */
export const STRIKE_SECTOR: StrikeSector = "sanidad";

/** Fuentes que se leen (orden de «Sobre los datos»). Cataluña e Illes Balears (robots.txt), La Rioja y Murcia
 * (desafío anti-robots) y Castilla-La Mancha (robots.txt) no se pueden leer automáticamente. */
export const SOURCES = [
  { name: "BOE", region: "Estado", url: "https://www.boe.es/" },
  { name: "BOJA", region: "Andalucía", url: "https://www.juntadeandalucia.es/eboja.html" },
  { name: "BOA", region: "Aragón", url: "https://www.boa.aragon.es/" },
  { name: "BOPA", region: "Asturias", url: "https://miprincipado.asturias.es/bopa" },
  { name: "BOC", region: "Canarias", url: "https://www.gobiernodecanarias.org/boc/" },
  { name: "BOC", region: "Cantabria", url: "https://boc.cantabria.es/boces/" },
  { name: "BOCYL", region: "Castilla y León", url: "https://bocyl.jcyl.es/" },
  { name: "BOCM", region: "Comunidad de Madrid", url: "https://www.bocm.es/" },
  {
    name: "Generalitat Valenciana",
    region: "Comunitat Valenciana",
    url: "https://habitatge.gva.es/es/web/dg-trabajo/vagues-serveis-minims",
  },
  { name: "DOE", region: "Extremadura", url: "https://doe.juntaex.es/" },
  { name: "DOG", region: "Galicia", url: "https://www.xunta.gal/diario-oficial-galicia" },
  { name: "BON", region: "Navarra", url: "https://bon.navarra.es/" },
  {
    name: "Gobierno Vasco",
    region: "País Vasco",
    url: "https://www.euskadi.eus/ordenes-servicios-minimos/web01-a2langiz/es/",
  },
];

/** Región → página de empleo de esa comunidad (enlace interno). */
export const REGION_PATH: Record<string, string> = {
  "Comunidad de Madrid": "/empleo/madrid",
  Andalucía: "/empleo/andalucia",
  "Comunitat Valenciana": "/empleo/comunidad-valenciana",
  Aragón: "/empleo/aragon",
  Navarra: "/empleo/navarra",
  "País Vasco": "/empleo/pais-vasco",
  Galicia: "/empleo/galicia",
  Asturias: "/empleo/asturias",
  Cantabria: "/empleo/cantabria",
  "Castilla y León": "/empleo/castilla-y-leon",
  Extremadura: "/empleo/extremadura",
  Canarias: "/empleo/canarias",
};

function dataDir() {
  return process.env.DATA_DIR ?? path.join(process.cwd(), "data");
}

export async function readStrikes(): Promise<StrikesFile | null> {
  try {
    const raw = JSON.parse(await readFile(path.join(dataDir(), "greves.json"), "utf8")) as StrikesFile;
    return Array.isArray(raw.items) ? raw : null;
  } catch {
    return null;
  }
}

/** Huelgas del sector del sitio y huelgas generales. */
export function isSectorStrike(strike: Pick<Strike, "sectors">, sector: StrikeSector = STRIKE_SECTOR): boolean {
  const s = strike.sectors ?? [];
  return s.includes(sector) || s.includes("general");
}

export const STATUS_LABEL: Record<StrikeStatus, string> = {
  "pre-aviso": "Convocada",
  "a decorrer": "En curso",
  confirmada: "Confirmada",
  desconvocada: "Desconvocada",
  suspensa: "Suspendida",
  decorreu: "Finalizada",
};

const MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];
const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

function parts(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m, d, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
}

/** «18 de diciembre» (con el año si es distinto de `refYear`). */
export function dayLabel(iso: string, refYear?: number): string {
  const { y, m, d } = parts(iso);
  const withYear = refYear !== undefined && y !== refYear;
  return `${d} de ${MONTHS[m - 1]}${withYear ? ` de ${y}` : ""}`;
}

export function weekdayLabel(iso: string): string {
  return WEEKDAYS[parts(iso).wd];
}

function shiftDays(today: string, days: number) {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Días seguidos juntos: «9 y 10 de diciembre», «del 9 al 12 de diciembre», «del 30 de noviembre al 2 de diciembre». */
export function periodLabel(days: string[], refYear: number): string {
  const sorted = [...new Set(days)].sort();
  if (sorted.length === 0) return "fecha no indicada";
  const runs: [string, string][] = [];
  for (const day of sorted) {
    const last = runs[runs.length - 1];
    if (last && shiftDays(last[1], 1) === day) last[1] = day;
    else runs.push([day, day]);
  }
  const range = (a: string, b: string) => {
    if (a === b) return dayLabel(a, refYear);
    const sameMonth = parts(a).m === parts(b).m && parts(a).y === parts(b).y;
    if (shiftDays(a, 1) === b && sameMonth) return `${parts(a).d} y ${dayLabel(b, refYear)}`;
    return sameMonth ? `del ${parts(a).d} al ${dayLabel(b, refYear)}` : `del ${dayLabel(a, refYear)} al ${dayLabel(b, refYear)}`;
  };
  const labels = runs.map(([a, b]) => range(a, b));
  return labels.length > 1 ? `${labels.slice(0, -1).join(", ")} y ${labels[labels.length - 1]}` : labels[0];
}

export function strikeDaysOf(strike: Pick<Strike, "ranges">): string[] {
  const out: string[] = [];
  for (const [a, b] of strike.ranges) for (let iso = a; iso <= b; iso = shiftDays(iso, 1)) out.push(iso);
  return out;
}

export type StrikesView = {
  upcoming: Strike[];
  ongoing: Strike[];
  recent: Strike[];
  cancelled: Strike[];
  updatedAt: string | null;
};

/** Próximas (empiezan hoy o después), en curso, finalizadas en los últimos 30 días, desconvocadas recientes o futuras. */
export function buildStrikesView(file: StrikesFile | null, today: string, sector: StrikeSector = STRIKE_SECTOR): StrikesView {
  const items = (file?.items ?? []).filter((s) => isSectorStrike(s, sector));
  const past30 = shiftDays(today, -30);
  const byStart = (a: Strike, b: Strike) => (a.start ?? "").localeCompare(b.start ?? "") || a.region.localeCompare(b.region);
  return {
    upcoming: items.filter((s) => s.status === "pre-aviso" && (s.start ?? "") >= today).sort(byStart),
    ongoing: items.filter((s) => s.status === "a decorrer").sort(byStart),
    recent: items.filter((s) => s.status === "decorreu" && (s.end ?? "") >= past30).sort(byStart).reverse(),
    cancelled: items.filter((s) => s.status === "desconvocada" && (s.end ?? s.start ?? "") >= past30).sort(byStart),
    updatedAt: file?.updatedAt ?? null,
  };
}

/** Días con huelga entre hoy y dentro de `days` días. */
export function strikeDays(strikes: Strike[], today: string, days = 56): string[] {
  const max = shiftDays(today, days);
  const out = new Set<string>();
  for (const s of strikes) for (const iso of strikeDaysOf(s)) if (iso >= today && iso <= max) out.add(iso);
  return [...out].sort();
}

/** Mismo estado, misma comunidad y mismas fechas → una sola tarjeta (varias resoluciones de la misma huelga). */
export type StrikeGroup = { key: string; status: StrikeStatus; region: string; days: string[]; items: Strike[] };

export function groupStrikes(strikes: Strike[]): StrikeGroup[] {
  const map = new Map<string, StrikeGroup>();
  for (const s of strikes) {
    const days = strikeDaysOf(s);
    const key = `${s.status}|${s.region}|${days.join(",")}`;
    const group = map.get(key) ?? { key, status: s.status, region: s.region, days, items: [] };
    group.items.push(s);
    map.set(key, group);
  }
  return [...map.values()];
}
