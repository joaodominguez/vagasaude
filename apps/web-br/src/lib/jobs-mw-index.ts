import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { Job } from "@/lib/jobs";

/**
 * Índice leve para o proxy (410 de vagas expiradas e redirects de landings sem volume) quando
 * SITE_JOBS_READONLY=1 (J6): nesse modo o jobs.db está parado e a fonte é o DATA_DIR/jobs.json
 * escrito pelo CMS (de forma atómica, a cada lote).
 *
 * Só guarda o que o proxy precisa (não o ficheiro de ~65 MB):
 *  - por slug: quantas vagas vivas (published/pending_review), quantas expiradas/duplicadas e o último lastSeenAt das expiradas;
 *  - por estado: título, profissão e cidade das vagas publicadas.
 * Recarrega quando o ficheiro muda (mtime/tamanho/inode; verificado no máximo 1x por segundo) e vive em
 * globalThis. Se o ficheiro faltar ou falhar, mantém o índice anterior; sem nenhum, devolve null (o
 * chamador faz o que fazia sem base: não decide 410 nem redirect).
 */
export type SlugInfo = { live: number; expired: number; lastSeen: string | null };
export type MwIndex = { slugs: Map<string, SlugInfo>; byDistrict: Map<string, Job[]> };

type State = { index: MwIndex | null; sig: string; checkedAt: number };
const KEY = Symbol.for("vagasaude.jobsMwIndex");
const CHECK_MS = 1000;

export function jobsReadonly(): boolean {
  return process.env.SITE_JOBS_READONLY === "1";
}

function state(): State {
  const g = globalThis as unknown as Record<symbol, State | undefined>;
  return (g[KEY] ??= { index: null, sig: "", checkedAt: 0 });
}

type Raw = {
  slug?: string; status?: string; lastSeenAt?: string | null;
  source?: string | null; sourceId?: string | null; dedupeHash?: string | null; reviewReason?: string | null;
  title?: string | null; profession?: string | null;
  locationDistrict?: string | null; locationConcelho?: string | null;
};

function build(text: string): MwIndex {
  const parsed = JSON.parse(text) as { jobs?: Raw[] } | Raw[];
  const list = Array.isArray(parsed) ? parsed : (parsed.jobs ?? []);
  const slugs = new Map<string, SlugInfo>();
  const byDistrict = new Map<string, Job[]>();
  // Originais vivas das duplicadas: uma duplicada com original publicada não conta como encerrada
  // (o pedido chega à página, que faz 308 para a original).
  const liveHashes = new Set<string>();
  const liveKeys = new Set<string>();
  for (const j of list) {
    if (j.status !== "published") continue;
    if (j.dedupeHash) liveHashes.add(j.dedupeHash);
    if (j.source && j.sourceId) liveKeys.add(`${j.source}:${j.sourceId}`);
  }
  for (const j of list) {
    if (typeof j.slug !== "string") continue;
    let s = slugs.get(j.slug);
    if (!s) slugs.set(j.slug, (s = { live: 0, expired: 0, lastSeen: null }));
    if (j.status === "published" || j.status === "pending_review") s.live++;
    // 15/12/2026: duplicadas sem original viva contam como encerradas (410 ao fim de 7 dias, como as expiradas).
    if (j.status === "expired" || (j.status === "duplicate" && !hasLiveOriginal(j, liveHashes, liveKeys))) {
      s.expired++;
      if (j.lastSeenAt && (s.lastSeen === null || j.lastSeenAt > s.lastSeen)) s.lastSeen = j.lastSeenAt;
    }
    if (j.status === "published" && j.locationDistrict) {
      const d = j.locationDistrict;
      let arr = byDistrict.get(d);
      if (!arr) byDistrict.set(d, (arr = []));
      arr.push({
        title: j.title ?? "",
        profession: j.profession ?? "",
        district: d,
        city: j.locationConcelho || d,
      } as Job);
    }
  }
  return { slugs, byDistrict };
}

const DUP_REASON = /^(?:Internal duplicate of|Duplicate of|Duplicado interno de|Duplicado de|Duplicato interno di|Duplicato di) ([^:\s]+):(\S+)$/;

function hasLiveOriginal(j: Raw, liveHashes: Set<string>, liveKeys: Set<string>): boolean {
  const named = DUP_REASON.exec(j.reviewReason || "");
  if (named && liveKeys.has(`${named[1]}:${named[2]}`)) return true;
  return Boolean(j.dedupeHash && liveHashes.has(j.dedupeHash));
}

export function getMwIndex(): MwIndex | null {
  const st = state();
  const now = Date.now();
  if (st.index && now - st.checkedAt < CHECK_MS) return st.index;
  st.checkedAt = now;
  const file = path.join(process.env.DATA_DIR ?? path.join(process.cwd(), "data"), "jobs.json");
  try {
    const s = statSync(file);
    const sig = `${s.mtimeMs}:${s.size}:${s.ino}`;
    if (st.index && sig === st.sig) return st.index;
    st.index = build(readFileSync(file, "utf8"));
    st.sig = sig;
  } catch {
    // ficheiro em falta ou a meio de uma troca: fica o índice anterior (ou null)
  }
  return st.index;
}
