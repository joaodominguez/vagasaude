import { createHash } from "node:crypto";
import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { BRAZIL_STATES } from "@/lib/brazil-states";

/**
 * D13 — partilha anónima de salários (ideia aprovada 28/11; BR primeiro, 10/12).
 *
 * Cada resposta guarda só: dia, função, estado, setor, salário bruto mensal e faixa de experiência.
 * Sem nome, email, texto livre nem IP. O IP só serve, em memória e cifrado com um sal diário, para limitar
 * respostas repetidas (MAX_PER_IP_PER_DAY); nunca é gravado.
 * As páginas só mostram agregados com pelo menos REPORTS_MIN_SAMPLE respostas (mediana e faixa típica).
 */

export const REPORTS_MIN_SAMPLE = 5;
export const MIN_AMOUNT = 1100;
export const MAX_AMOUNT = 40000;
const MAX_PER_IP_PER_DAY = 3;
const LOOKBACK_DAYS = 365;

export const REPORT_SECTORS = ["Privado", "Público", "Filantrópico"] as const;
export const EXPERIENCE_BANDS = ["Menos de 2 anos", "2 a 4 anos", "5 a 9 anos", "10 anos ou mais"] as const;
const STATE_NAMES = new Set<string>(BRAZIL_STATES.map((s) => s.name));

export type SalaryReport = {
  day: string;
  role: string;
  state: string;
  sector: (typeof REPORT_SECTORS)[number];
  amount: number;
  experience: (typeof EXPERIENCE_BANDS)[number];
};

function dataDir() {
  return process.env.DATA_DIR ?? path.join(process.cwd(), "data");
}

function reportsPath() {
  return path.join(dataDir(), "salary-reports.jsonl");
}

/** Valida o corpo do pedido. Devolve a resposta limpa ou uma mensagem de erro para o utilizador. */
export function validateReport(
  body: Record<string, unknown> | null,
  roleSlugs: Set<string>,
): { report: Omit<SalaryReport, "day"> } | { error: string } {
  if (!body) return { error: "Pedido inválido." };
  const role = typeof body.role === "string" ? body.role : "";
  const state = typeof body.state === "string" ? body.state : "";
  const sector = typeof body.sector === "string" ? body.sector : "";
  const experience = typeof body.experience === "string" ? body.experience : "";
  const amount = Number(String(body.amount ?? "").replace(/\./g, "").replace(",", "."));
  if (!roleSlugs.has(role)) return { error: "Escolha a função." };
  if (!STATE_NAMES.has(state)) return { error: "Escolha o estado." };
  if (!(REPORT_SECTORS as readonly string[]).includes(sector)) return { error: "Escolha o setor." };
  if (!(EXPERIENCE_BANDS as readonly string[]).includes(experience)) return { error: "Escolha a experiência." };
  if (!Number.isFinite(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
    return {
      error: `Informe o salário bruto mensal entre R$ ${MIN_AMOUNT.toLocaleString("pt-BR")} e R$ ${MAX_AMOUNT.toLocaleString("pt-BR")}.`,
    };
  }
  return {
    report: {
      role,
      state,
      sector: sector as SalaryReport["sector"],
      experience: experience as SalaryReport["experience"],
      amount: Math.round(amount),
    },
  };
}

// Limite por IP: só em memória, com hash e sal do dia (o IP em claro nunca fica guardado).
const rateLimit = { day: "", counts: new Map<string, number>() };

export function allowFromIp(ip: string, now = new Date()): boolean {
  const day = now.toISOString().slice(0, 10);
  if (rateLimit.day !== day) {
    rateLimit.day = day;
    rateLimit.counts.clear();
  }
  const salt = `${day}:${process.env.SALARY_REPORTS_SALT ?? "vagasaude-br"}`;
  const key = createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 16);
  const count = rateLimit.counts.get(key) ?? 0;
  if (count >= MAX_PER_IP_PER_DAY) return false;
  rateLimit.counts.set(key, count + 1);
  return true;
}

export async function saveReport(report: Omit<SalaryReport, "day">, now = new Date()) {
  await mkdir(dataDir(), { recursive: true });
  const line: SalaryReport = { day: now.toISOString().slice(0, 10), ...report };
  await appendFile(reportsPath(), `${JSON.stringify(line)}\n`, { mode: 0o640 });
}

export async function readReports(now = Date.now()): Promise<SalaryReport[]> {
  const raw = await readFile(reportsPath(), "utf8").catch(() => "");
  const since = new Date(now - LOOKBACK_DAYS * 86_400_000).toISOString().slice(0, 10);
  const out: SalaryReport[] = [];
  for (const line of raw.split("\n")) {
    if (!line.trim()) continue;
    try {
      const report = JSON.parse(line) as SalaryReport;
      if (report.day >= since && Number.isFinite(report.amount)) out.push(report);
    } catch {
      // linha corrompida: ignora
    }
  }
  return out;
}

function quantile(sorted: number[], q: number) {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export type ReportStats = { count: number; median: number; p25: number; p75: number };

/** Agregado da função (e do estado, se dado). Null abaixo da amostra mínima: nunca se mostra uma resposta isolada. */
export async function reportStats(role: string, state?: string | null): Promise<ReportStats | null> {
  const amounts = (await readReports())
    .filter((r) => r.role === role && (!state || r.state === state))
    .map((r) => r.amount)
    .sort((a, b) => a - b);
  if (amounts.length < REPORTS_MIN_SAMPLE) return null;
  return {
    count: amounts.length,
    median: quantile(amounts, 0.5),
    p25: quantile(amounts, 0.25),
    p75: quantile(amounts, 0.75),
  };
}
