import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OposicionesView } from "@/components/oposiciones-view";
import { getJobs } from "@/lib/jobs-data";
import {
  OPOSICIONES_MIN_PROFESSION,
  buildOposicionesMetadata,
  filterOposiciones,
  listOposiciones,
  resolveOposicionSegments,
} from "@/lib/oposiciones";

export const dynamic = "force-static";
export const revalidate = 600;

type Params = Promise<{ profession: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { profession: slug } = await params;
  const resolved = resolveOposicionSegments(slug);
  if (!resolved) return { title: "Oposiciones no encontradas", robots: { index: false } };
  const count = filterOposiciones(
    listOposiciones(await getJobs()),
    resolved.profession,
    null,
  ).length;
  // Abaixo do mínimo a página continua a abrir (200), fora do índice, em vez de 404 (07/12/2026):
  // as categorias vão e voltam e o 404 gerava avisos na Search Console.
  const meta = buildOposicionesMetadata(resolved.profession, null, count);
  return count < OPOSICIONES_MIN_PROFESSION ? { ...meta, robots: { index: false, follow: true } } : meta;
}

/** /oposiciones/<profesión>: con menos de OPOSICIONES_MIN_PROFESSION convocatorias abre igual, con noindex. */
export default async function OposicionesProfessionPage({ params }: { params: Params }) {
  const { profession: slug } = await params;
  const resolved = resolveOposicionSegments(slug);
  if (!resolved?.profession) notFound();
  const all = listOposiciones(await getJobs());
  return <OposicionesView all={all} profession={resolved.profession} district={null} />;
}
