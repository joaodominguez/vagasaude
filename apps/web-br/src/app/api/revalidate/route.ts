import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getCmsSettings, resetCmsSettingsCache } from "@/lib/cms-settings";
import { refreshEmails } from "@/lib/cms-emails";
import { refreshPages, refreshPortals } from "@/lib/cms-pages";
import { cmsArticlesEnabled } from "@/lib/cms-articles";
import { resetCmsJobsCache } from "@/lib/cms-jobs";
import { refreshArticlesFromCms } from "@/lib/news";

/**
 * Chamado pelo CMS (revalidateSite) quando mudam as definições do site:
 * POST http://127.0.0.1:<porta>/api/revalidate com o cabeçalho x-revalidate-token (= REVALIDATE_TOKEN do site,
 * igual ao SITES_REVALIDATE_TOKEN do CMS). Limpa a cache das definições e regenera as páginas.
 * Só POST e só cabeçalho: o token nunca vai no URL (acabaria nos logs). Sem REVALIDATE_TOKEN → 404.
 */
export const dynamic = "force-dynamic";

function sameToken(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function POST(request: Request) {
  const expected = process.env.REVALIDATE_TOKEN;
  if (!expected) return NextResponse.json({ ok: false }, { status: 404 });
  const token = request.headers.get("x-revalidate-token") ?? "";
  if (!sameToken(token, expected)) return NextResponse.json({ ok: false }, { status: 401 });
  resetCmsSettingsCache();
  resetCmsJobsCache();
  // artigos do CMS: atualização imediata (sem ETag) antes de regenerar, para as páginas novas já levarem o artigo
  await refreshArticlesFromCms();
  // páginas fixas e modelos de email (CMS_PAGES / CMS_EMAILS): atualização forçada, sem ETag; sem as variáveis não faz nada
  await Promise.all([refreshPages(true), refreshPortals(true), refreshEmails(true)]);
  // dados legais (settings.legal): memória fresca antes de regenerar as páginas
  if (process.env.CMS_PAGES === "1") await getCmsSettings();
  revalidatePath("/", "layout");
  // o feed RSS é um route handler estático: não entra no layout, regenera-se à parte
  if (cmsArticlesEnabled()) revalidatePath("/noticias/rss.xml");
  return NextResponse.json({ ok: true, at: new Date().toISOString() });
}
