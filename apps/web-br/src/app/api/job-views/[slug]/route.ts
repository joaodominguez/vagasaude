import { jobViewsLast } from "@/lib/site-stats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Prova social na página da vaga (D12): quantas pessoas viram a vaga nos últimos 7 dias.
 * O número só sai a partir do limite (JOB_VIEWS_MIN, por defeito 15): abaixo, `null` e a página não mostra nada
 * («vista 3 vezes» ficaria mal). JOB_VIEWS_SHOW=0 desliga a exibição (a contagem continua).
 * A página está em cache na Cloudflare, por isso o número vem daqui e não do HTML.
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
