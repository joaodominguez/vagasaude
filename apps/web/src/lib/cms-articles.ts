import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";

/**
 * Artigos (notícias) lidos do CMS.
 *
 * - Desligado por omissão: precisa de CMS_ARTICLES=1 + CMS_URL + CMS_TENANT + CMS_INGEST_TOKEN. Sem isso,
 *   news.ts lê content/noticias como sempre.
 * - Leitura SÍNCRONA (listArticles/getArticle são síncronos e usados em server components): fonte =
 *   memória (globalThis) -> cópia em disco DATA_DIR/cms-articles-last.json -> null (news.ts usa os .md do build).
 * - Se a cópia em memória tem mais de 60 s, arranca em segundo plano (sem esperar) um pedido condicional com ETag.
 * - /api/revalidate faz await de um refresh forçado (sem ETag) antes do revalidatePath.
 * - Recusas (mantém-se a versão anterior, log no máximo 1 linha/min): resposta inválida ou vazia, um md que não
 *   passa o parse (o mesmo parseArticle de news.ts, passado como callback), menos de metade dos artigos.
 * - node:http e não fetch (como cms-settings.ts): um fetch no-store tornaria dinâmicas as páginas estáticas/ISR.
 * - Em fase de build (NEXT_PHASE=phase-production-build) não há rede: o build é determinístico.
 * - Só do lado do servidor.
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

/** Valida a forma e faz o parse de cada md com o parseArticle do site. Lança se algo falhar. */
function validate(raw: unknown, parse: ParseFn): CmsRawArticle[] {
  const list = (raw as { articles?: unknown } | null)?.articles;
  if (!Array.isArray(list) || list.length === 0) throw new Error("lista de artigos vazia ou inválida");
  const seen = new Set<string>();
  const out: CmsRawArticle[] = [];
  for (const item of list as Array<Record<string, unknown>>) {
    const slug = item?.slug;
    const md = item?.md;
    if (typeof slug !== "string" || typeof md !== "string" || !slug || !md) throw new Error("artigo sem slug/md");
    if (seen.has(slug)) throw new Error(`slug duplicado: ${slug}`);
    seen.add(slug);
    parse(`${slug}.md`, md); // lança se o frontmatter/campos não forem válidos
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
    // at=0: a cópia em disco conta como velha, por isso arranca logo um refresh em segundo plano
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
    // disco não gravável: continua com a memória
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
          resolve({ status: "error", reason: "JSON inválido" });
        }
      });
      res.on("error", () => resolve({ status: "error", reason: "erro de leitura" }));
    });
    req.on("timeout", () => req.destroy());
    req.on("error", () => resolve({ status: "error", reason: "CMS inacessível" }));
  });
}

async function doRefresh(parse: ParseFn, force: boolean): Promise<boolean> {
  const base = process.env.CMS_URL!.replace(/\/$/, "");
  const url = `${base}/api/site-content/articles?tenant=${encodeURIComponent(process.env.CMS_TENANT!)}`;
  const prev = store.snap;
  const res = await request(url, process.env.CMS_INGEST_TOKEN!, force ? null : (prev?.etag ?? null));
  if (res.status === "error") {
    logLimited(`refresh falhou, mantém-se a versão anterior (${res.reason})`);
    return false;
  }
  if (res.status === 304) {
    if (prev) prev.at = Date.now();
    return true;
  }
  try {
    const articles = validate(res.body, parse);
    if (prev && articles.length < prev.articles.length / 2) {
      throw new Error(`só ${articles.length} artigos contra ${prev.articles.length} da versão anterior`);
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
    // news.ts não tem cache persistente a limpar: listArticles() só é memoizada por pedido (React cache)
    if (changed) writeDisk(next);
    return true;
  } catch (error) {
    logLimited(`resposta recusada, mantém-se a versão anterior (${(error as Error).message})`);
    return false;
  }
}

/** Refresh do CMS. force=true ignora o ETag (usado por /api/revalidate). Nunca lança. */
export function refreshCmsArticles(parse: ParseFn, force = false): Promise<boolean> {
  if (!cmsArticlesEnabled()) return Promise.resolve(false);
  if (store.inflight) {
    // um refresh forçado não se pode contentar com um em curso (pode ser anterior à alteração)
    return force ? store.inflight.then(() => refreshCmsArticles(parse, true)) : store.inflight;
  }
  store.lastAttempt = Date.now();
  const run = doRefresh(parse, force)
    .catch((error: Error) => {
      logLimited(`erro inesperado (${error.message})`);
      return false;
    })
    .finally(() => {
      store.inflight = null;
    });
  store.inflight = run;
  return run;
}

/**
 * Leitura síncrona: artigos em bruto do CMS (memória -> disco) ou null (news.ts usa os .md do build).
 * Pode arrancar um refresh em segundo plano, nunca o espera.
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
