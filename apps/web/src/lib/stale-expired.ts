import { readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * C5 no vagasaude.pt (04/12, OK do utilizador «sim, avança com o 3 no saude PT», prazo escolhido por ele: 30 dias).
 * Vagas encerradas há mais de 30 dias respondem 410 (com a página normal de vaga encerrada, lib/gone-page.ts) em vez de
 * 200 + noindex. Medido antes (GSC 06/11–03/12): com 30 dias saem 2 132 vagas e perdiam-se ~4 cliques/mês (0,1 %);
 * com 7 dias seriam 146 cliques (2,5 %), por isso no PT o prazo é maior do que nos outros sites (7).
 *
 * Índice leve para o proxy, a partir do DATA_DIR/jobs.json que o CMS escreve de forma atómica a cada lote (J6):
 * por slug, quantas vagas vivas, quantas expiradas e o último lastSeenAt das expiradas. Recarrega quando o
 * ficheiro muda (verificado no máximo 1x por segundo); sem ficheiro ou com erro, responde false (nunca 410 por
 * engano).
 */
export const EXPIRED_GONE_DAYS = 30;

type SlugInfo = { live: number; expired: number; lastSeen: string | null };
type State = { slugs: Map<string, SlugInfo> | null; sig: string; checkedAt: number };
type Raw = { slug?: string; status?: string; lastSeenAt?: string | null };

const KEY = Symbol.for("vagasaude.staleExpiredIndex");

function state(): State {
  const g = globalThis as unknown as Record<symbol, State | undefined>;
  return (g[KEY] ??= { slugs: null, sig: "", checkedAt: 0 });
}

export function buildSlugIndex(list: Raw[]): Map<string, SlugInfo> {
  const slugs = new Map<string, SlugInfo>();
  for (const job of list) {
    if (typeof job.slug !== "string") continue;
    let info = slugs.get(job.slug);
    if (!info) slugs.set(job.slug, (info = { live: 0, expired: 0, lastSeen: null }));
    if (job.status === "published" || job.status === "pending_review") info.live++;
    if (job.status === "expired") {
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
    // Mantém o índice anterior (ou nenhum).
  }
  return st.slugs;
}

/** Só decide com a vaga expirada, sem nenhuma viva com o mesmo slug e vista pela última vez há > EXPIRED_GONE_DAYS dias. */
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
