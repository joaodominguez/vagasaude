import type { Metadata } from "next";
import { RecentJobsView } from "@/components/recent-jobs-view";
import { getJobs } from "@/lib/jobs-data";
import { buildRecentMetadata, listRecentJobs } from "@/lib/recent-jobs";

// ISR like the categories: the data changes with every collection run and the HTML refreshes every 10 min.
export const dynamic = "force-static";
export const revalidate = 600;

export async function generateMetadata(): Promise<Metadata> {
  return buildRecentMetadata(listRecentJobs(await getJobs()));
}

export default async function RecentJobsPage() {
  const allJobs = await getJobs();
  return <RecentJobsView set={listRecentJobs(allJobs)} allJobs={allJobs} />;
}
