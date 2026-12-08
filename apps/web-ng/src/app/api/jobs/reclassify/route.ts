import { NextResponse } from "next/server";
import {
  collapseDuplicateHashes,
  reclassifyAltroProfessions,
  shortenPublishedJobTitles,
} from "@/lib/job-store";
import { siteJobsReadonly } from "@/lib/job-repository";

export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
}

export async function POST(request: Request) {
  const expected = process.env.SCRAPER_API_TOKEN;
  const auth = request.headers.get("authorization") || "";
  if (!expected || auth !== `Bearer ${expected}`) return unauthorized();

  // J6: o CMS é o único escritor das vagas.
  if (siteJobsReadonly()) {
    return NextResponse.json({ error: "read-only (SITE_JOBS_READONLY)" }, { status: 409 });
  }

  const shortened = await shortenPublishedJobTitles();
  const reclassified = await reclassifyAltroProfessions();
  const deduped = await collapseDuplicateHashes();
  return NextResponse.json({
    ok: true,
    shortenedTitles: shortened.changed,
    reclassified: reclassified.changed,
    collapsedDuplicates: deduped.collapsed,
    total: reclassified.total,
  });
}
