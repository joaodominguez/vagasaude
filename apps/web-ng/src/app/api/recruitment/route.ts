import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** There is no public listing API for recruitment notices. */
export function GET() {
  return NextResponse.json({ error: "Not found." }, { status: 404 });
}
