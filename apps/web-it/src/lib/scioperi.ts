import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Scioperi nel pubblico impiego (Cruscotto degli scioperi, Dipartimento della Funzione Pubblica), letti da
 * DATA_DIR/greves.json — scritto sul server da scrapers-it/tools/scioperi_dfp.py (stesso schema di Portugal).
 * Stati: proclamato → in corso → concluso; «revocato» quando lo scrive il Cruscotto; «non più in elenco» quando
 * sparisce dal Cruscotto prima della data di inizio.
 */

export type StrikeStatus = "pre-aviso" | "a decorrer" | "confirmada" | "desconvocada" | "suspensa" | "decorreu";

export type Strike = {
  id: string;
  entity: string;
  unions: string[];
  joining?: string[];
  period: string;
  scope: string;
  area: string;
  areas: string[];
  kind?: string;
  partialDay?: boolean;
  ranges: [string, string][];
  start: string | null;
  end: string | null;
  openEnded: boolean;
  cancelled: boolean;
  note: string | null;
  status: StrikeStatus;
  url?: string;
  firstSeen: string;
  lastSeen: string;
  goneAt: string | null;
};

export type StrikesFile = {
  source: string;
  sourceName: string;
  updatedAt: string;
  items: Strike[];
};

export const CRUSCOTTO_URL = "https://crusc-gepas.perlapa.gov.it/";

/** Settore del sito: OfferteScuola → scuola. */
export const STRIKE_SECTOR: "scuola" | "sanita" = "sanita";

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

const SCHOOL_TEXT = /scuol|docent|\bATA\b|educativ|istituti|istituzioni scolastiche|INVALSI|dirigenti scolastici/i;

/**
 * Scuola: comparto ISTRUZIONE RICERCA con personale della scuola (fuori quelli solo di università/ricerca),
 * oppure scioperi di più comparti (generali, plurisettoriali) che includono la scuola.
 * Sanità: comparto SANITA'.
 */
export function isSectorStrike(strike: Pick<Strike, "areas" | "period" | "scope">, sector = STRIKE_SECTOR): boolean {
  if (sector === "sanita") return strike.areas.some((a) => /^SANIT/i.test(a));
  if (!strike.areas.some((a) => /ISTRUZIONE/i.test(a))) return false;
  return strike.areas.length > 1 || SCHOOL_TEXT.test(`${strike.period} ${strike.scope}`);
}

export const STATUS_LABEL: Record<StrikeStatus, string> = {
  "pre-aviso": "Proclamato",
  "a decorrer": "In corso",
  confirmada: "Confermato",
  desconvocada: "Revocato",
  suspensa: "Non più in elenco",
  decorreu: "Concluso",
};

export const KIND_LABEL: Record<string, string> = {
  generale: "Sciopero generale",
  pubblicoimpiego: "Pubblico impiego",
  nazionale: "Nazionale",
  singolocomparto: "Comparto",
  singolaamministrazione: "Singola amministrazione",
};

const MONTHS = [
  "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
  "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre",
];
const WEEKDAYS = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];

function parts(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m, d, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
}

/** «18 dicembre» (con l'anno se diverso da `refYear`). */
export function dayLabel(iso: string, refYear?: number): string {
  const { y, m, d } = parts(iso);
  const withYear = refYear !== undefined && y !== refYear;
  return `${d === 1 ? "1°" : d} ${MONTHS[m - 1]}${withYear ? ` ${y}` : ""}`;
}

export function weekdayLabel(iso: string): string {
  return WEEKDAYS[parts(iso).wd];
}

function shiftDays(today: string, days: number) {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Giorni consecutivi uniti: «18 e 19 dicembre», «dal 22 maggio al 21 giugno». */
export function periodLabel(days: string[], refYear: number): string {
  const sorted = [...new Set(days)].sort();
  if (sorted.length === 0) return "data non indicata";
  const runs: [string, string][] = [];
  for (const day of sorted) {
    const last = runs[runs.length - 1];
    if (last && shiftDays(last[1], 1) === day) last[1] = day;
    else runs.push([day, day]);
  }
  if (runs.length === 1 && runs[0][0] !== runs[0][1]) {
    const [a, b] = runs[0];
    if (shiftDays(a, 1) === b && parts(a).m === parts(b).m) return `${parts(a).d} e ${dayLabel(b, refYear)}`;
    return `dal ${dayLabel(a, refYear)} al ${dayLabel(b, refYear)}`;
  }
  const labels = runs.map(([a, b]) => (a === b ? dayLabel(a, refYear) : `dal ${dayLabel(a, refYear)} al ${dayLabel(b, refYear)}`));
  return labels.length > 1 ? `${labels.slice(0, -1).join(", ")} e ${labels[labels.length - 1]}` : labels[0];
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

/**
 * Prossimi (proclamati, iniziano oggi o dopo), in corso, conclusi negli ultimi 30 giorni, revocati/non più in elenco
 * con data negli ultimi 30 giorni o futura.
 */
export function buildStrikesView(file: StrikesFile | null, today: string, sector = STRIKE_SECTOR): StrikesView {
  const items = (file?.items ?? []).filter((s) => isSectorStrike(s, sector));
  const past30 = shiftDays(today, -30);
  const byStart = (a: Strike, b: Strike) => (a.start ?? "").localeCompare(b.start ?? "") || a.entity.localeCompare(b.entity);
  return {
    upcoming: items.filter((s) => ["pre-aviso", "confirmada"].includes(s.status) && (s.start ?? "") >= today).sort(byStart),
    ongoing: items.filter((s) => ["a decorrer", "confirmada"].includes(s.status) && (s.start ?? "") < today).sort(byStart),
    recent: items.filter((s) => s.status === "decorreu" && (s.end ?? "") >= past30).sort(byStart).reverse(),
    cancelled: items
      .filter((s) => ["desconvocada", "suspensa"].includes(s.status) && (s.end ?? s.start ?? "") >= past30)
      .sort(byStart),
    updatedAt: file?.updatedAt ?? null,
  };
}

/** Giorni con sciopero tra oggi e fra `days` giorni. */
export function strikeDays(strikes: Strike[], today: string, days = 56): string[] {
  const max = shiftDays(today, days);
  const out = new Set<string>();
  for (const s of strikes) for (const iso of strikeDaysOf(s)) if (iso >= today && iso <= max) out.add(iso);
  return [...out].sort();
}

/** Stesso stato e stesse date → una sola scheda (il 20 novembre 2026 c'erano 7 proclamazioni per la scuola). */
export type StrikeGroup = { key: string; status: StrikeStatus; days: string[]; items: Strike[] };

export function groupStrikes(strikes: Strike[]): StrikeGroup[] {
  const map = new Map<string, StrikeGroup>();
  for (const s of strikes) {
    const days = strikeDaysOf(s);
    const key = `${s.status}|${days.join(",")}`;
    const group = map.get(key) ?? { key, status: s.status, days, items: [] };
    group.items.push(s);
    map.set(key, group);
  }
  return [...map.values()];
}
