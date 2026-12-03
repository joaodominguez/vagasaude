import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { resetCmsSettingsCache } from "@/lib/cms-settings";

/**
 * Chamado pelo CMS (revalidateSite) quando mudam as definições do site:
 * POST http://127.0.0.1:<porta>/api/revalidate com o cabeçalho x-revalidate-token (= REVALIDATE_TOKEN do site,
 * igual ao SITES_REVALIDATE_TOKEN do CMS). Limpa a cache das definições e regenera as páginas.
 * Só POST e só cabeçalho: o token nunca vai no URL (acabaria nos logs). Sem REVALIDATE_TOKEN → 404.
 */
export const dynamic = "force-dynamic";

function sameToken(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function POST(request: Request) {
  const expected = process.env.REVALIDATE_TOKEN;
  if (!expected) return NextResponse.json({ ok: false }, { status: 404 });
  const token = request.headers.get("x-revalidate-token") ?? "";
  if (!sameToken(token, expected)) return NextResponse.json({ ok: false }, { status: 401 });
  resetCmsSettingsCache();
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true, at: new Date().toISOString() });
}
