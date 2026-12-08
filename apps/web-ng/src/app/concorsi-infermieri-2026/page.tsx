import type { Metadata } from "next";
import { HubView } from "@/components/hub-view";
import { filterConcorsi, listConcorsi } from "@/lib/concorsi";
import { HUBS, hubMetadata } from "@/lib/concorsi-hubs";
import { getJobs } from "@/lib/jobs-data";
import { NOINDEX_FOLLOW } from "@/lib/index-policy";

export const dynamic = "force-static";
export const revalidate = 600;

const hub = HUBS.find((item) => item.slug === "concorsi-infermieri-2026")!;

export async function generateMetadata(): Promise<Metadata> {
  const all = listConcorsi(await getJobs());
  // a) 03/12: doppione di /concorsi/<professione> → noindex,follow (lib/index-policy.ts).
  return { ...hubMetadata(hub, filterConcorsi(all, hub.profession, null).length), robots: NOINDEX_FOLLOW };
}

export default async function HubPage() {
  const jobs = await getJobs();
  return <HubView hub={hub} all={listConcorsi(jobs)} jobs={jobs} />;
}
