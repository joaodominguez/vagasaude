import { jobViewsLast } from "@/lib/site-stats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Prova sociale sulla scheda (D12): quante persone hanno visto l'offerta negli ultimi 7 giorni.
 * Il numero esce solo dalla soglia in su (JOB_VIEWS_MIN, predefinito 15): sotto, `null` e la scheda non mostra nulla
 * («vista 3 volte» farebbe un cattivo effetto). JOB_VIEWS_SHOW=0 spegne la visualizzazione (il conteggio continua).
 * La pagina è in cache su Cloudflare, per questo il numero arriva da qui e non dall'HTML.
 */
const MIN = Number(process.env.JOB_VIEWS_MIN ?? 15);

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const valid = /^[a-z0-9-]{3,200}$/.test(slug);
  const show = process.env.JOB_VIEWS_SHOW !== "0";
  const views = valid ? jobViewsLast(slug, 7) : 0;
  return Response.json(
    { views: show && views >= MIN ? views : null },
    { headers: { "Cache-Control": "public, max-age=300, s-maxage=600" } },
  );
}
