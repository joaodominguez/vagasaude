import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";

/**
 * Articoli/notizie letti dal CMS (cms.quase.pt), roteiro CMS fase 3 (02/12/2026).
 *
 * - Spento di default: serve CMS_ARTICLES=1 + CMS_URL + CMS_TENANT + CMS_INGEST_TOKEN. Senza, news.ts legge
 *   content/noticias come sempre.
 * - Lettura SINCRONA (listArticles/getArticle sono sincroni e usati nei server component): sorgente =
 *   memoria (globalThis) -> copia su disco DATA_DIR/cms-articles-last.json -> null (news.ts usa i .md del build).
 * - Se la copia in memoria ha più di 60 s, parte in background (senza attesa) una richiesta condizionale con ETag.
 * - /api/revalidate fa await di un refresh forzato (senza ETag) prima di revalidatePath.
 * - Rifiuti (si tiene la versione precedente, log max 1 riga/min): risposta non valida o vuota, un md che non
 *   passa il parse (lo stesso parseArticle di news.ts, passato come callback), meno della metà degli articoli.
 * - node:http e non fetch (come cms-settings.ts): un fetch no-store renderebbe dinamiche le pagine statiche/ISR.
 * - In fase di build (NEXT_PHASE=phase-production-build) niente rete: il build è deterministico.
 * - Solo lato server.
 */
export type CmsRawArticle = { slug: string; md: string };
export type ParseFn = (filename: string, raw: string) => unknown;

type Snapshot = { etag: string | null; updatedAt: string | null; articles: CmsRawArticle[]; at: number };
type Store = {
  snap: Snapshot | null;
  diskTried: boolean;
  inflight: Promise<boolean> | null;
  lastAttempt: number;
  lastLog: number;
};

const STALE_MS = 60_000;
const TIMEOUT_MS = 3_000;
const MAX_BYTES = 8_000_000;
const LOG_EVERY_MS = 60_000;

const store: Store = ((globalThis as { __cmsArticlesStore?: Store }).__cmsArticlesStore ??= {
  snap: null,
  diskTried: false,
  inflight: null,
  lastAttempt: 0,
  lastLog: 0,
});

export function cmsArticlesEnabled(): boolean {
  return (
    process.env.CMS_ARTICLES === "1" &&
    !!process.env.CMS_URL &&
    !!process.env.CMS_TENANT &&
    !!process.env.CMS_INGEST_TOKEN
  );
}

function logLimited(message: string) {
  const now = Date.now();
  if (now - store.lastLog < LOG_EVERY_MS) return;
  store.lastLog = now;
  console.warn(`[cms-articles] ${message}`);
}

function diskFile(): string | null {
  const dir = process.env.DATA_DIR;
  return dir ? path.join(dir, "cms-articles-last.json") : null;
}

/** Valida la forma e fa il parse di ogni md con il parseArticle del sito. Lancia se qualcosa non va. */
function validate(raw: unknown, parse: ParseFn): CmsRawArticle[] {
  const list = (raw as { articles?: unknown } | null)?.articles;
  if (!Array.isArray(list) || list.length === 0) throw new Error("lista articoli vuota o non valida");
  const seen = new Set<string>();
  const out: CmsRawArticle[] = [];
  for (const item of list as Array<Record<string, unknown>>) {
    const slug = item?.slug;
    const md = item?.md;
    if (typeof slug !== "string" || typeof md !== "string" || !slug || !md) throw new Error("articolo senza slug/md");
    if (seen.has(slug)) throw new Error(`slug duplicato: ${slug}`);
    seen.add(slug);
    parse(`${slug}.md`, md); // lancia se il frontmatter/campi non sono validi
    out.push({ slug, md });
  }
  return out;
}

function loadDisk(parse: ParseFn): Snapshot | null {
  const file = diskFile();
  if (!file) return null;
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8")) as {
      etag?: string | null;
      updatedAt?: string | null;
    };
    const articles = validate(data, parse);
    // at=0: la copia su disco conta come vecchia, quindi parte subito un refresh in background
    return { etag: data.etag ?? null, updatedAt: data.updatedAt ?? null, articles, at: 0 };
  } catch {
    return null;
  }
}

function writeDisk(snap: Snapshot) {
  const file = diskFile();
  if (!file) return;
  try {
    const tmp = `${file}.tmp-${process.pid}`;
    fs.writeFileSync(
      tmp,
      JSON.stringify({ etag: snap.etag, updatedAt: snap.updatedAt, articles: snap.articles }),
    );
    fs.renameSync(tmp, file);
  } catch {
    // disco non scrivibile: si continua con la memoria
  }
}

type FetchResult =
  | { status: 304 }
  | { status: 200; body: unknown; etag: string | null }
  | { status: "error"; reason: string };

function request(url: string, token: string, etag: string | null): Promise<FetchResult> {
  return new Promise((resolve) => {
    const mod = url.startsWith("https:") ? https : http;
    const headers: Record<string, string> = { accept: "application/json", authorization: `Bearer ${token}` };
    if (etag) headers["if-none-match"] = etag;
    const req = mod.get(url, { timeout: TIMEOUT_MS, headers }, (res) => {
      if (res.statusCode === 304) {
        res.resume();
        resolve({ status: 304 });
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        resolve({ status: "error", reason: `HTTP ${res.statusCode}` });
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_BYTES) {
          req.destroy();
          resolve({ status: "error", reason: "resposta demasiado grande" });
          return;
        }
        chunks.push(chunk);
      });
      res.on("end", () => {
        try {
          const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
          const header = res.headers.etag;
          resolve({ status: 200, body, etag: typeof header === "string" ? header : null });
        } catch {
          resolve({ status: "error", reason: "JSON non valido" });
        }
      });
      res.on("error", () => resolve({ status: "error", reason: "errore di lettura" }));
    });
    req.on("timeout", () => req.destroy());
    req.on("error", () => resolve({ status: "error", reason: "CMS non raggiungibile" }));
  });
}

async function doRefresh(parse: ParseFn, force: boolean): Promise<boolean> {
  const base = process.env.CMS_URL!.replace(/\/$/, "");
  const url = `${base}/api/site-content/articles?tenant=${encodeURIComponent(process.env.CMS_TENANT!)}`;
  const prev = store.snap;
  const res = await request(url, process.env.CMS_INGEST_TOKEN!, force ? null : (prev?.etag ?? null));
  if (res.status === "error") {
    logLimited(`refresh fallito, si tiene la versione precedente (${res.reason})`);
    return false;
  }
  if (res.status === 304) {
    if (prev) prev.at = Date.now();
    return true;
  }
  try {
    const articles = validate(res.body, parse);
    if (prev && articles.length < prev.articles.length / 2) {
      throw new Error(`solo ${articles.length} articoli contro ${prev.articles.length} della versione precedente`);
    }
    const body = res.body as { updatedAt?: unknown; version?: unknown };
    const etag = res.etag ?? (body.version != null ? `"${String(body.version)}"` : null);
    const next: Snapshot = {
      etag,
      updatedAt: typeof body.updatedAt === "string" ? body.updatedAt : null,
      articles,
      at: Date.now(),
    };
    const changed =
      !prev || prev.etag !== etag || JSON.stringify(prev.articles) !== JSON.stringify(articles) || force;
    store.snap = next;
    // news.ts non ha una cache persistente da svuotare: listArticles() è memoizzata solo per richiesta (React cache)
    if (changed) writeDisk(next);
    return true;
  } catch (error) {
    logLimited(`risposta rifiutata, si tiene la versione precedente (${(error as Error).message})`);
    return false;
  }
}

/** Refresh del CMS. force=true ignora l'ETag (usato da /api/revalidate). Non lancia mai. */
export function refreshCmsArticles(parse: ParseFn, force = false): Promise<boolean> {
  if (!cmsArticlesEnabled()) return Promise.resolve(false);
  if (store.inflight) {
    // un refresh forzato non può accontentarsi di uno in corso (potrebbe essere precedente alla modifica)
    return force ? store.inflight.then(() => refreshCmsArticles(parse, true)) : store.inflight;
  }
  store.lastAttempt = Date.now();
  const run = doRefresh(parse, force)
    .catch((error: Error) => {
      logLimited(`errore inatteso (${error.message})`);
      return false;
    })
    .finally(() => {
      store.inflight = null;
    });
  store.inflight = run;
  return run;
}

/**
 * Lettura sincrona: articoli grezzi del CMS (memoria -> disco) o null (news.ts usa i .md del build).
 * Può avviare un refresh in background, mai attenderlo.
 */
export function cmsArticlesSync(parse: ParseFn): CmsRawArticle[] | null {
  if (!cmsArticlesEnabled()) return null;
  if (!store.snap && !store.diskTried) {
    store.diskTried = true;
    store.snap = loadDisk(parse);
  }
  const inBuild = process.env.NEXT_PHASE === "phase-production-build";
  if (!inBuild && !store.inflight) {
    const last = Math.max(store.snap?.at ?? 0, store.lastAttempt);
    if (Date.now() - last > STALE_MS) void refreshCmsArticles(parse, false);
  }
  return store.snap ? store.snap.articles : null;
}
