/**
 * Vagas que deixaram de ser vistas (25y, 09/12/2026).
 *
 * A ingestão só fazia expirar as vagas ausentes quando a fonte devolvia pelo menos 1 vaga:
 * uma fonte que passa a devolver 0 (ou que foi desligada, ex.: BOIB a 23/11) deixava as vagas
 * publicadas para sempre. Agora, em cada ingestão:
 *  - a fonte desta ingestão devolveu 0 (lote dado como completo) → expiram as vagas dela não vistas há > 7 dias;
 *  - qualquer fonte → expiram as vagas não vistas há > 30 dias (fontes desligadas ou paradas).
 * Uma vaga com prazo de candidatura no futuro nunca expira por esta regra.
 * O aviso de fonte a 0 já existe: scrapers/tools/scraper_health.py (4 corridas seguidas).
 */
export const EMPTY_SOURCE_MAX_DAYS = 7;
export const ANY_SOURCE_MAX_DAYS = 30;
const DAY_MS = 24 * 3600 * 1000;

type ExpirableJob = {
  source: string;
  status: string;
  lastSeenAt?: string | null;
  updatedAt?: string | null;
  expiresAt?: string | null;
};

function parseDate(value: string | null | undefined): number {
  if (!value) return Number.NaN;
  const iso = Date.parse(value);
  if (!Number.isNaN(iso)) return iso;
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(value.trim());
  return dmy ? Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]), 23, 59) : Number.NaN;
}

/** Marca como "expired" as vagas publicadas há demasiado tempo sem serem vistas; devolve quantas. */
export function expireLongUnseen<T extends ExpirableJob>(
  jobs: T[],
  source: string,
  sourceReturnedNothing: boolean,
  nowIso: string,
): number {
  const now = Date.parse(nowIso);
  let expired = 0;
  for (const job of jobs) {
    if (job.status !== "published") continue;
    const maxDays =
      job.source === source && sourceReturnedNothing ? EMPTY_SOURCE_MAX_DAYS : ANY_SOURCE_MAX_DAYS;
    const seen = parseDate(job.lastSeenAt || job.updatedAt);
    if (Number.isNaN(seen) || now - seen <= maxDays * DAY_MS) continue;
    if (job.expiresAt) {
      const deadline = parseDate(job.expiresAt);
      // Prazo ainda por chegar, ou ilegível: fica (o prazo trata dela).
      if (Number.isNaN(deadline) || deadline >= now) continue;
    }
    job.status = "expired";
    job.updatedAt = nowIso;
    expired += 1;
  }
  return expired;
}
