import { NextResponse } from "next/server";
import { SALARY_ROLES } from "@/lib/salary-observatory";
import { allowFromIp, saveReport, validateReport } from "@/lib/salary-reports";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ROLE_SLUGS = new Set(SALARY_ROLES.map((role) => role.slug));

/** D13: recebe uma resposta anónima de salário (ver lib/salary-reports.ts). */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;

  // Campo-armadilha: invisível para pessoas, preenchido por robôs. Responde «ok» sem gravar.
  if (body && typeof body.website === "string" && body.website.trim() !== "") {
    return NextResponse.json({ ok: true }, { status: 201 });
  }

  const result = validateReport(body, ROLE_SLUGS);
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";
  if (!allowFromIp(ip)) {
    return NextResponse.json(
      { error: "Recebemos várias respostas a partir desta conexão hoje. Tente novamente amanhã." },
      { status: 429 },
    );
  }

  await saveReport(result.report);
  return NextResponse.json({ ok: true }, { status: 201 });
}
