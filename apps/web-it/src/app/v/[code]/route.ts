import { listAllStoredJobs } from "@/lib/job-store";
import { jobPath, SITE_URL } from "@/lib/seo";

// 16/12/2026 (utilizador): links curtos para o WhatsApp — /v/<8 primeiros caracteres do id da vaga>.
// Reencaminha (302) para a página da vaga, com os parâmetros que vierem no link (utm_*). A página da vaga
// trata sozinha das encerradas (página de vaga encerrada / 410). Código desconhecido → lista (/offerte).
export const dynamic = "force-dynamic";

const CODE = /^[0-9a-f]{8}$/;

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toLowerCase();
  let slug: string | undefined;
  if (CODE.test(code)) {
    const jobs = await listAllStoredJobs();
    const matches = jobs.filter((job) => typeof job.id === "string" && job.id.toLowerCase().startsWith(code));
    // Se dois ids partilharem os 8 caracteres, preferir a vaga publicada (a lista já vem da mais recente para a mais antiga).
    slug = (matches.find((job) => job.status === "published") ?? matches[0])?.slug;
  }
  const target = new URL(slug ? jobPath(slug) : "/offerte", SITE_URL);
  target.search = new URL(request.url).search;
  return new Response(null, {
    status: 302,
    headers: {
      Location: target.toString(),
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
