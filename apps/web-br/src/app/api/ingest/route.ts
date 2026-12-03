import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { mirrorIngestToCms, proxyIngestToCms } from "@/lib/cms-ingest-mirror";
import { siteJobsReadonly } from "@/lib/job-repository";
import { ingestJobs, type IngestJobInput } from "@/lib/job-store";
import { JOBS_CACHE_TAG } from "@/lib/jobs-data";

export const dynamic = "force-dynamic";

const SECTORS = new Set(["publico", "privado", "ipss"]);

function unauthorized() {
  return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
}

export async function POST(request: Request) {
  const expected = process.env.SCRAPER_API_TOKEN;
  if (!expected) {
    return NextResponse.json(
      { error: "SCRAPER_API_TOKEN não configurado." },
      { status: 503 },
    );
  }

  const auth = request.headers.get("authorization") || "";
  if (auth !== `Bearer ${expected}`) {
    return unauthorized();
  }

  // J6 (SITE_JOBS_READONLY=1): o site não grava vagas; o lote segue byte a byte para o CMS e devolve-se a resposta dele.
  if (siteJobsReadonly()) {
    const raw = Buffer.from(await request.arrayBuffer().catch(() => new ArrayBuffer(0)));
    const proxied = await proxyIngestToCms(raw, request.headers.get("content-type"));
    if (proxied.kind === "unconfigured") {
      return NextResponse.json({ error: "CMS não configurado (CMS_URL/CMS_TENANT/CMS_INGEST_TOKEN)." }, { status: 503 });
    }
    if (proxied.kind === "failed") {
      return NextResponse.json({ error: "CMS indisponível ou resposta inválida.", detail: proxied.reason }, { status: 502 });
    }
    if (proxied.status === 204 || proxied.status === 304) return new Response(null, { status: proxied.status });
    return NextResponse.json(proxied.json, { status: proxied.status });
  }

  // Texto em bruto: o mesmo corpo, byte a byte, é reencaminhado para o CMS (J3, CMS_JOBS_MIRROR=1).
  const rawBody = await request.text().catch(() => "");
  let body: {
    source?: unknown;
    jobs?: unknown;
    authoritative?: unknown;
  } | null = null;
  try {
    body = JSON.parse(rawBody.replace(/^\uFEFF/, ""));
  } catch {
    body = null;
  }

  const source = typeof body?.source === "string" ? body.source.trim() : "";
  if (!source || !Array.isArray(body?.jobs)) {
    return NextResponse.json(
      { error: "Pedido inválido. Esperado { source, jobs[] }." },
      { status: 400 },
    );
  }

  const jobs: IngestJobInput[] = [];
  for (const item of body.jobs) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const sector = String(row.sector || "");
    if (!SECTORS.has(sector)) continue;
    jobs.push({
      title: String(row.title || ""),
      company: String(row.company || ""),
      location_district: String(row.location_district || ""),
      location_concelho:
        row.location_concelho == null ? null : String(row.location_concelho),
      profession: String(row.profession || "Outros"),
      specialty: row.specialty == null ? null : String(row.specialty),
      sector: sector as IngestJobInput["sector"],
      contract_type:
        row.contract_type == null ? null : String(row.contract_type),
      description: String(row.description || ""),
      requirements:
        row.requirements == null ? null : String(row.requirements),
      salary: row.salary == null ? null : String(row.salary),
      application_url: String(row.application_url || ""),
      source,
      source_id: String(row.source_id || ""),
      published_at: row.published_at == null ? null : String(row.published_at),
      expires_at: row.expires_at == null ? null : String(row.expires_at),
      status: (row.status as IngestJobInput["status"]) || undefined,
      review_reason:
        row.review_reason == null ? null : String(row.review_reason),
    });
  }

  const result = await ingestJobs(source, jobs, {
    authoritative: body?.authoritative === true,
  });
  // J3: o mesmo lote vai também para o CMS (só depois de gravado no site; nunca faz falhar a resposta).
  await mirrorIngestToCms(rawBody, source, result);
  // In-memory job-store já invalida por mtime; limpar Data Cache do Next.
  revalidateTag(JOBS_CACHE_TAG, "max");
  return NextResponse.json(result);
}
