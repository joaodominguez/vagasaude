import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getCmsSettings, resetCmsSettingsCache } from "@/lib/cms-settings";
import { refreshEmails } from "@/lib/cms-emails";
import { refreshPages, refreshPortals } from "@/lib/cms-pages";
import { resetCmsJobsCache } from "@/lib/cms-jobs";
import { cmsArticlesEnabled } from "@/lib/cms-articles";
import { refreshArticlesFromCms } from "@/lib/news";

/**
 * Chiamato dal CMS (cms-payload, revalidateSite) quando cambiano le impostazioni del sito:
 * POST http://127.0.0.1:<porta>/api/revalidate con l'header x-revalidate-token (= REVALIDATE_TOKEN del sito,
 * uguale a SITES_REVALIDATE_TOKEN del CMS). Svuota la cache delle impostazioni e rigenera le pagine.
 * Solo POST e solo header: il token non va mai nell'URL (finirebbe nei log). Senza REVALIDATE_TOKEN → 404.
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
  // artículos del CMS: actualización inmediata (sin ETag) antes de regenerar, para que las páginas nuevas ya tengan el artículo
  await refreshArticlesFromCms();
  // páginas fijas y plantillas de email (CMS_PAGES / CMS_EMAILS): actualización forzada, sin ETag; sin las variables no hace nada
  await Promise.all([refreshPages(true), refreshPortals(true), refreshEmails(true)]);
  // datos legales (settings.legal): memoria fresca antes de regenerar las páginas
  if (process.env.CMS_PAGES === "1") await getCmsSettings();
  revalidatePath("/", "layout");
  // el feed RSS es un route handler estático: no entra en el layout, se regenera aparte
  if (cmsArticlesEnabled()) revalidatePath("/noticias/rss.xml");
  return NextResponse.json({ ok: true, at: new Date().toISOString() });
}
