import type { Metadata } from "next";
import { ConvocatoriasView } from "@/components/convocatorias-view";
import { buildConvocatoriasMetadata, listConvocatorias } from "@/lib/convocatorias";
import { getJobs } from "@/lib/jobs-data";

export const dynamic = "force-static";
export const revalidate = 600;

export async function generateMetadata(): Promise<Metadata> {
  const items = listConvocatorias(await getJobs());
  const metadata = buildConvocatoriasMetadata(null, null, items.length);
  // Sin convocatorias abiertas la página existe (enlace de menú) pero no se indexa.
  return items.length === 0
    ? { ...metadata, robots: { index: false, follow: true } }
    : metadata;
}

export default async function ConvocatoriasPage() {
  const all = listConvocatorias(await getJobs());
  return <ConvocatoriasView all={all} profession={null} district={null} />;
}
