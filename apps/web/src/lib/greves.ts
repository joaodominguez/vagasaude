import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Greves na saúde (pré-avisos da DGAEP), lidas de DATA_DIR/greves.json — escrito no servidor por
 * /var/www/vagaeducacao/scrapers/tools/greves_dgaep.py (o mesmo leitor do VagaEducação, com --out para os dois sites) (metodologia do «Hoje há greve?»: pré-aviso ≠ greve; «desconvocada» quando a DGAEP
 * o escreve; «suspensa» quando o pré-aviso sai da lista oficial antes de começar).
 */

export type GreveStatus = "pre-aviso" | "a decorrer" | "confirmada" | "desconvocada" | "suspensa" | "decorreu";

export type Greve = {
  id: string;
  entity: string;
  unions: string[];
  period: string;
  scope: string;
  area: string;
  areas: string[];
  ranges: [string, string][];
  start: string | null;
  end: string | null;
  openEnded: boolean;
  cancelled: boolean;
  partialCancel: boolean;
  note: string | null;
  status: GreveStatus;
  firstSeen: string;
  lastSeen: string;
  goneAt: string | null;
  confirmations: { url: string; title: string; source: string }[];
};

export type GrevesFile = {
  source: string;
  sourceName: string;
  updatedAt: string;
  items: Greve[];
};

export const DGAEP_URL =
  "https://www.dgaep.gov.pt/index.cfm?OBJID=32B5C008-D957-4C3E-B00A-2ECE2208212A&ComDest=0&Tab=4";

function dataDir() {
  return process.env.DATA_DIR ?? path.join(process.cwd(), "data");
}

export async function readGreves(): Promise<GrevesFile | null> {
  try {
    const raw = JSON.parse(await readFile(path.join(dataDir(), "greves.json"), "utf8")) as GrevesFile;
    return Array.isArray(raw.items) ? raw : null;
  } catch {
    return null;
  }
}

/** Saúde e greves gerais («Todas»). */
export function isHealthStrike(greve: Pick<Greve, "areas" | "scope">): boolean {
  return greve.areas.some((area) => /sa[úu]de/i.test(area) || area === "Todas") || /greve geral/i.test(greve.scope);
}

/** Siglas mais comuns nos pré-avisos de saúde e greves gerais → nome por extenso. */
export const UNION_NAMES: Record<string, string> = {
  SEP: "Sindicato dos Enfermeiros Portugueses",
  SIM: "Sindicato Independente dos Médicos",
  FNAM: "Federação Nacional dos Médicos",
  SMN: "Sindicato dos Médicos do Norte",
  SMZS: "Sindicato dos Médicos da Zona Sul",
  SINDEPOR: "Sindicato Democrático dos Enfermeiros de Portugal",
  ASPE: "Associação Sindical Portuguesa dos Enfermeiros",
  STAL: "Sindicato Nacional dos Trabalhadores da Administração Local",
  FESINAP: "Federação de Sindicatos Independentes da Administração Pública",
  FNSTFPS: "Federação Nacional dos Sindicatos dos Trabalhadores em Funções Públicas e Sociais",
  SINTAP: "Sindicato dos Trabalhadores da Administração Pública",
  FESAP: "Federação de Sindicatos da Administração Pública",
  STE: "Sindicato dos Quadros Técnicos do Estado",
};

export function unionName(acronym: string): string | null {
  const key = acronym.trim();
  return UNION_NAMES[key] ?? UNION_NAMES[key.replace(/\./g, "")] ?? null;
}

export const STATUS_LABEL: Record<GreveStatus, string> = {
  "pre-aviso": "Pré-aviso",
  "a decorrer": "A decorrer",
  confirmada: "Confirmada",
  desconvocada: "Desconvocada",
  suspensa: "Suspensa",
  decorreu: "Já decorreu",
};

const MONTHS = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
const WEEKDAYS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

function parts(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m, d, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
}

/** «9 de dezembro» (com o ano quando é diferente de `refYear`; -2 = sempre com ano). */
export function dayLabel(iso: string, refYear?: number): string {
  const { y, m, d } = parts(iso);
  const withYear = refYear === -2 || (refYear !== undefined && refYear >= 0 && y !== refYear);
  return `${d} de ${MONTHS[m - 1]}${withYear ? ` de ${y}` : ""}`;
}

export function weekdayLabel(iso: string): string {
  return WEEKDAYS[parts(iso).wd];
}

/** Dias seguidos juntam-se: [9,10,11,12,14] → [[9,12],[14,14]] (datas ISO). */
function mergeRuns(ranges: [string, string][]): [string, string][] {
  const sorted = [...ranges].sort((a, b) => a[0].localeCompare(b[0]));
  const out: [string, string][] = [];
  for (const [a, b] of sorted) {
    const last = out[out.length - 1];
    if (last && shiftDays(last[1], 1) >= a) {
      if (b > last[1]) last[1] = b;
    } else {
      out.push([a, b]);
    }
  }
  return out;
}

function joinPt(labels: string[]) {
  return labels.length > 1 ? `${labels.slice(0, -1).join(", ")} e ${labels[labels.length - 1]}` : labels[0] ?? "";
}

/**
 * «9 de dezembro», «9 a 12, 14 a 19 e 21 a 24 de dezembro», «26 de dezembro de 2026 a 4 de janeiro de 2027»,
 * «desde 31 de março, por tempo indeterminado». O ano só aparece quando não é `refYear`.
 */
export function periodLabel(greve: Pick<Greve, "ranges" | "start" | "openEnded">, refYear: number): string {
  if (!greve.start) return "sem data indicada";
  if (greve.openEnded) return `desde ${dayLabel(greve.start, refYear)}, por tempo indeterminado`;
  const runs = mergeRuns(greve.ranges);
  // Corridas dentro do mesmo mês agrupam-se por mês: «9 a 12, 14 a 19 e 21 a 24 de dezembro».
  const byMonth: { key: string; parts: string[]; last: string }[] = [];
  const loose: string[] = [];
  for (const [a, b] of runs) {
    const pa = parts(a);
    const pb = parts(b);
    if (pa.y === pb.y && pa.m === pb.m) {
      const key = a.slice(0, 7);
      let group = byMonth.find((g) => g.key === key);
      if (!group) byMonth.push((group = { key, parts: [], last: b }));
      group.parts.push(a === b ? `${pa.d}` : `${pa.d} a ${pb.d}`);
      group.last = b;
    } else {
      loose.push(`${dayLabel(a, pa.y === pb.y ? refYear : -2)} a ${dayLabel(b, pa.y === pb.y ? refYear : -2)}`);
    }
  }
  const monthLabels = byMonth.map((g) => {
    const { y, m } = parts(g.last);
    return `${joinPt(g.parts)} de ${MONTHS[m - 1]}${y !== refYear ? ` de ${y}` : ""}`;
  });
  const all = [...monthLabels, ...loose];
  return all.length > 3 ? `${all.slice(0, 3).join("; ")} e mais ${all.length - 3} períodos` : all.join("; ");
}

/** «Setorial - (Educadores de Infância e Professores…)» → { kind: "Setorial", who: "Educadores de Infância e Professores…" }. */
export function scopeLabel(scope: string): { kind: string | null; who: string } {
  const m = scope.match(/^\s*(Setorial|Greve Geral|Geral|Nacional|Regional|Local)\s*[-–]?\s*\(?(.*?)\)?\s*$/i);
  if (!m) return { kind: null, who: scope };
  const general = /geral/i.test(m[1]);
  return { kind: m[1], who: m[2] || (general ? "Todos os trabalhadores da Administração Pública, incluindo os serviços de saúde" : m[1]) };
}

export type GrevesView = {
  upcoming: Greve[];
  ongoing: Greve[];
  recent: Greve[];
  cancelled: Greve[];
  updatedAt: string | null;
};

function shiftDays(today: string, days: number) {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Próximas (pré-aviso/confirmada, começam hoje ou depois), a decorrer (começaram e não acabaram, incl. «sem termo» do
 * último ano), recentes (acabaram nos últimos 30 dias) e desconvocadas/suspensas desde há 30 dias.
 */
export function buildGrevesView(file: GrevesFile | null, today: string): GrevesView {
  const items = (file?.items ?? []).filter(isHealthStrike);
  const past30 = shiftDays(today, -30);
  const byStart = (a: Greve, b: Greve) => (a.start ?? "").localeCompare(b.start ?? "") || a.entity.localeCompare(b.entity);
  return {
    upcoming: items.filter((g) => ["pre-aviso", "confirmada"].includes(g.status) && (g.start ?? "") >= today).sort(byStart),
    ongoing: items.filter((g) => ["a decorrer", "confirmada"].includes(g.status) && (g.start ?? "") < today).sort(byStart),
    recent: items.filter((g) => g.status === "decorreu" && (g.end ?? "") >= past30).sort(byStart).reverse(),
    cancelled: items
      .filter((g) => ["desconvocada", "suspensa"].includes(g.status) && (g.end ?? g.start ?? "") >= past30)
      .sort(byStart),
    updatedAt: file?.updatedAt ?? null,
  };
}

/** Dias com greve marcada entre hoje e daqui a `days` dias. */
export function strikeDays(greves: Greve[], today: string, days = 60): string[] {
  const max = shiftDays(today, days);
  const out = new Set<string>();
  for (const greve of greves) {
    for (const [a, b] of greve.ranges) {
      for (let iso = a < today ? today : a; iso <= b && iso <= max; iso = shiftDays(iso, 1)) out.add(iso);
    }
  }
  return [...out].sort();
}

/**
 * Pré-aviso «de cobertura»: sem termo ou com mais de 31 dias (o STTS entrega um para o ano inteiro). Conta-se à parte
 * no topo da página para não dizer «37 dias com greve» quando há um único aviso anual.
 */
export function isLongNotice(greve: Pick<Greve, "openEnded" | "start" | "end">): boolean {
  if (greve.openEnded || !greve.start || !greve.end) return greve.openEnded;
  const days = (Date.parse(`${greve.end}T00:00:00Z`) - Date.parse(`${greve.start}T00:00:00Z`)) / 86_400_000 + 1;
  return days > 31;
}
