import { readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * C5 (04/12, OK del usuario «sim, avança com o C5 no Saúde ES»; igual que Saúde BR desde 14/11 y Educação PT
 * desde 04/12): las ofertas cerradas hace más de 7 días responden 410 en vez de 200 + noindex. Google y Bing las
 * retiran antes y el rastreo va a las ofertas nuevas. Medido antes (GSC 06/11–03/12): esas páginas solo tuvieron
 * 4 clics y 23 impresiones más de 7 días después de cerrar.
 *
 * Índice ligero para el proxy, desde DATA_DIR/jobs.json (espejo que el CMS escribe de forma atómica en cada lote,
 * J6): por slug, cuántas ofertas vivas, cuántas caducadas y el último lastSeenAt de las caducadas. Se recarga cuando
 * el fichero cambia (como mucho 1 vez por segundo); sin fichero o con error responde false (nunca 410 por error).
 */
export const EXPIRED_GONE_DAYS = 7;

type SlugInfo = { live: number; expired: number; lastSeen: string | null };
type State = { slugs: Map<string, SlugInfo> | null; sig: string; checkedAt: number };
type Raw = {
  slug?: string; status?: string; lastSeenAt?: string | null;
  source?: string | null; sourceId?: string | null; dedupeHash?: string | null; reviewReason?: string | null;
};

const KEY = Symbol.for("vacantessalud.staleExpiredIndex");

function state(): State {
  const g = globalThis as unknown as Record<symbol, State | undefined>;
  return (g[KEY] ??= { slugs: null, sig: "", checkedAt: 0 });
}

const DUP_REASON = /^(?:Internal duplicate of|Duplicate of|Duplicado interno de|Duplicado de|Duplicato interno di|Duplicato di) ([^:\s]+):(\S+)$/;

/** Duplicada cuja original (nomeada no reviewReason ou com o mesmo dedupeHash) ainda está publicada. */
function hasLiveOriginal(job: Raw, liveHashes: Set<string>, liveKeys: Set<string>): boolean {
  const named = DUP_REASON.exec(job.reviewReason || "");
  if (named && liveKeys.has(`${named[1]}:${named[2]}`)) return true;
  return Boolean(job.dedupeHash && liveHashes.has(job.dedupeHash));
}

export function buildSlugIndex(list: Raw[]): Map<string, SlugInfo> {
  const slugs = new Map<string, SlugInfo>();
  // 15/12/2026: duplicada sem original viva conta como encerrada (410 aos 7 dias); com original viva não conta,
  // para o pedido chegar à página, que faz 308 para a original.
  const liveHashes = new Set<string>();
  const liveKeys = new Set<string>();
  for (const job of list) {
    if (job.status !== "published") continue;
    if (job.dedupeHash) liveHashes.add(job.dedupeHash);
    if (job.source && job.sourceId) liveKeys.add(`${job.source}:${job.sourceId}`);
  }
  for (const job of list) {
    if (typeof job.slug !== "string") continue;
    let info = slugs.get(job.slug);
    if (!info) slugs.set(job.slug, (info = { live: 0, expired: 0, lastSeen: null }));
    if (job.status === "published" || job.status === "pending_review") info.live++;
    if (job.status === "expired" || (job.status === "duplicate" && !hasLiveOriginal(job, liveHashes, liveKeys))) {
      info.expired++;
      if (job.lastSeenAt && (info.lastSeen === null || job.lastSeenAt > info.lastSeen)) info.lastSeen = job.lastSeenAt;
    }
  }
  return slugs;
}

function index(): Map<string, SlugInfo> | null {
  const st = state();
  const now = Date.now();
  if (st.slugs && now - st.checkedAt < 1000) return st.slugs;
  st.checkedAt = now;
  const file = path.join(process.env.DATA_DIR ?? path.join(process.cwd(), "data"), "jobs.json");
  try {
    const s = statSync(file);
    const sig = `${s.mtimeMs}:${s.size}:${s.ino}`;
    if (st.slugs && sig === st.sig) return st.slugs;
    const parsed = JSON.parse(readFileSync(file, "utf8")) as { jobs?: Raw[] } | Raw[];
    st.slugs = buildSlugIndex(Array.isArray(parsed) ? parsed : (parsed.jobs ?? []));
    st.sig = sig;
  } catch {
    // Mantiene el índice anterior (o ninguno).
  }
  return st.slugs;
}

/** Solo con oferta caducada, sin ninguna viva con el mismo slug y vista por última vez hace > 7 días. */
export function isStaleExpired(info: SlugInfo | undefined, now: number = Date.now()): boolean {
  if (!info || !info.expired || info.live > 0 || !info.lastSeen) return false;
  const seen = Date.parse(info.lastSeen);
  return Number.isFinite(seen) && now - seen > EXPIRED_GONE_DAYS * 86_400_000;
}

export function isStaleExpiredSlug(slug: string, now: number = Date.now()): boolean {
  try {
    return isStaleExpired(index()?.get(slug), now);
  } catch {
    return false;
  }
}
