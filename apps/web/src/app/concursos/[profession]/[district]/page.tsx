import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConcursosView } from "@/components/concursos-view";
import { getJobs } from "@/lib/jobs-data";
import {
  CONCURSOS_MIN_COMBO,
  buildConcursosMetadata,
  filterConcursos,
  listConcursos,
  resolveConcursoSegments,
} from "@/lib/concursos";

export const dynamic = "force-static";
export const revalidate = 600;

type Params = Promise<{ profession: string; district: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { profession: p, district: d } = await params;
  const resolved = resolveConcursoSegments(p, d);
  if (!resolved) return { title: "Concursos não encontrados", robots: { index: false } };
  const count = filterConcursos(
    listConcursos(await getJobs()),
    resolved.profession,
    resolved.district,
  ).length;
  // Abaixo do mínimo a página abre (200) fora do índice, em vez de 404 (07/12/2026): as categorias vão e voltam e o 404 gerava avisos na Search Console.
  const meta = buildConcursosMetadata(resolved.profession, resolved.district, count);
  return count < CONCURSOS_MIN_COMBO ? { ...meta, robots: { index: false, follow: true } } : meta;
}

/** /concursos/<profissão>/<distrito>: só com ≥3 procedimentos abertos; caso contrário, 404. */
export default async function ConcursosComboPage({ params }: { params: Params }) {
  const { profession: p, district: d } = await params;
  const resolved = resolveConcursoSegments(p, d);
  if (!resolved?.profession || !resolved.district) notFound();
  const all = listConcursos(await getJobs());
  return (
    <ConcursosView all={all} profession={resolved.profession} district={resolved.district} />
  );
}
