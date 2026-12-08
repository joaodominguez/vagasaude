import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConcorsiView } from "@/components/concorsi-view";
import { getJobs } from "@/lib/jobs-data";
import {
  CONCORSI_MIN_PROFESSION,
  buildConcorsiMetadata,
  filterConcorsi,
  listConcorsi,
  resolveConcorsoSegments,
} from "@/lib/concorsi";

export const dynamic = "force-static";
export const revalidate = 600;

type Params = Promise<{ profession: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { profession: slug } = await params;
  const resolved = resolveConcorsoSegments(slug);
  if (!resolved) return { title: "Concorsi non trovati", robots: { index: false } };
  const count = filterConcorsi(
    listConcorsi(await getJobs()),
    resolved.profession,
    null,
  ).length;
  // Abaixo do mínimo a página abre (200) fora do índice, em vez de 404 (07/12/2026): as categorias vão e voltam e o 404 gerava avisos na Search Console.
  const meta = buildConcorsiMetadata(resolved.profession, null, count);
  return count < CONCORSI_MIN_PROFESSION ? { ...meta, robots: { index: false, follow: true } } : meta;
}

/** /concorsi/<professione>: esiste solo con almeno 1 bando aperto; abaixo do mínimo abre com noindex. */
export default async function ConcorsiProfessionPage({ params }: { params: Params }) {
  const { profession: slug } = await params;
  const resolved = resolveConcorsoSegments(slug);
  if (!resolved?.profession) notFound();
  const all = listConcorsi(await getJobs());
  return <ConcorsiView all={all} profession={resolved.profession} district={null} />;
}
