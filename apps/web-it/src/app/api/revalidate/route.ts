import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getCmsSettings, resetCmsSettingsCache } from "@/lib/cms-settings";
import { cmsArticlesEnabled } from "@/lib/cms-articles";
import { refreshEmails } from "@/lib/cms-emails";
import { resetCmsJobsCache } from "@/lib/cms-jobs";
import { refreshPages, refreshPortals } from "@/lib/cms-pages";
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
  // articoli del CMS: aggiornamento immediato (no ETag) prima di rigenerare, così le pagine nuove hanno già l'articolo
  await refreshArticlesFromCms();
  // páginas fixas, portais e modelos de email (CMS_PAGES / CMS_EMAILS): refresh forçado, sem ETag; sem as flags não faz nada
  await Promise.all([refreshPages(true), refreshPortals(true), refreshEmails(true)]);
  // dados legais (settings.legal): memória fresca antes de rigenerar as páginas
  if (process.env.CMS_PAGES === "1") await getCmsSettings();
  revalidatePath("/", "layout");
  // il feed RSS è un route handler statico: non rientra nel layout, va rigenerato a parte
  if (cmsArticlesEnabled()) revalidatePath("/notizie/rss.xml");
  return NextResponse.json({ ok: true, at: new Date().toISOString() });
}
