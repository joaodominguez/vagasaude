import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { ingestRecruitmentNotices } from "@/lib/recruitment";

export const dynamic = "force-dynamic";

/** Request bodies above this size are rejected (2 MB). */
const MAX_BODY_BYTES = 2 * 1024 * 1024;

function sameToken(given: string, expected: string) {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * POST /api/recruitment/ingest
 * Authorization: Bearer SCRAPER_API_TOKEN
 * Body: { source: string, notices: Notice[] }
 * Stores aggregated recruitment notices (never JobPostings). Responds with { created, updated, ignored }.
 */
export async function POST(request: Request) {
  const expected = process.env.SCRAPER_API_TOKEN;
  if (!expected) {
    return NextResponse.json(
      { error: "SCRAPER_API_TOKEN is not configured." },
      { status: 503 },
    );
  }
  const auth = request.headers.get("authorization") || "";
  if (!sameToken(auth, `Bearer ${expected}`)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Request body too large (max 2 MB)." }, { status: 413 });
  }
  const raw = await request.text().catch(() => "");
  if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Request body too large (max 2 MB)." }, { status: 413 });
  }

  let body: { source?: unknown; notices?: unknown } | null = null;
  try {
    body = JSON.parse(raw);
  } catch {
    body = null;
  }

  const source = typeof body?.source === "string" ? body.source.trim() : "";
  if (!source || source.length > 80 || !Array.isArray(body?.notices)) {
    return NextResponse.json(
      { error: "Invalid request. Expected { source, notices[] }." },
      { status: 400 },
    );
  }
  const notices = body.notices.filter(
    (item): item is Record<string, unknown> =>
      Boolean(item) && typeof item === "object" && !Array.isArray(item),
  );
  if (notices.length !== body.notices.length) {
    return NextResponse.json(
      { error: "Invalid request. Every notice must be an object." },
      { status: 400 },
    );
  }

  const result = await ingestRecruitmentNotices(source, notices);
  return NextResponse.json(result);
}
