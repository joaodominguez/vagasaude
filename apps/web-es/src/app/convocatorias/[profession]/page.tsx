import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConvocatoriasView } from "@/components/convocatorias-view";
import { getJobs } from "@/lib/jobs-data";
import {
  CONVOCATORIAS_MIN_PROFESSION,
  buildConvocatoriasMetadata,
  filterConvocatorias,
  listConvocatorias,
  resolveConvocatoriaSegments,
} from "@/lib/convocatorias";

export const dynamic = "force-static";
export const revalidate = 600;

type Params = Promise<{ profession: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { profession: slug } = await params;
  const resolved = resolveConvocatoriaSegments(slug);
  if (!resolved) return { title: "Convocatorias no encontradas", robots: { index: false } };
  const count = filterConvocatorias(
    listConvocatorias(await getJobs()),
    resolved.profession,
    null,
  ).length;
  // Abaixo do mínimo a página continua a abrir (200), fora do índice, em vez de 404 (07/12/2026):
  // as categorias vão e voltam e o 404 gerava avisos na Search Console.
  const meta = buildConvocatoriasMetadata(resolved.profession, null, count);
  return count < CONVOCATORIAS_MIN_PROFESSION ? { ...meta, robots: { index: false, follow: true } } : meta;
}

/** /convocatorias/<profesión>: con menos de CONVOCATORIAS_MIN_PROFESSION convocatorias abre igual, con noindex. */
export default async function ConvocatoriasProfessionPage({ params }: { params: Params }) {
  const { profession: slug } = await params;
  const resolved = resolveConvocatoriaSegments(slug);
  if (!resolved?.profession) notFound();
  const all = listConvocatorias(await getJobs());
  return <ConvocatoriasView all={all} profession={resolved.profession} district={null} />;
}
