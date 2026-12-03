import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { validateEmailTemplate } from "@/lib/cms-emails-validate";

/**
 * Chamado pelo CMS antes de gravar um modelo de email: POST http://127.0.0.1:<porta>/api/emails/validate
 * com Authorization: Bearer <CMS_INGEST_TOKEN> e corpo { key, subject, html, text }.
 * Faz o render real desse modelo com dados de exemplo (1 e 3 vagas, filtros, caracteres especiais). NÃO envia nada.
 * 200 { ok: true }; 422 { ok: false, error } com uma mensagem legível; 401 sem chave válida; 404 sem CMS_INGEST_TOKEN (rota desligada).
 */
export const dynamic = "force-dynamic";

const MAX_BYTES = 1_000_000;

function sameToken(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function POST(request: Request) {
  const expected = process.env.CMS_INGEST_TOKEN;
  if (!expected) return NextResponse.json({ ok: false }, { status: 404 });
  const auth = request.headers.get("authorization") ?? "";
  if (!sameToken(auth, `Bearer ${expected}`)) return NextResponse.json({ ok: false }, { status: 401 });
  const text = await request.text().catch(() => "");
  if (text.length > MAX_BYTES) return NextResponse.json({ ok: false, error: "modelo demasiado grande" }, { status: 413 });
  let body: { key?: unknown; subject?: unknown; html?: unknown; text?: unknown } | null = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ ok: false, error: "pedido inválido: é preciso JSON { key, subject, html, text }" }, { status: 400 });
  }
  const error = validateEmailTemplate({ key: body.key, subject: body.subject, html: body.html, text: body.text });
  if (error) return NextResponse.json({ ok: false, error }, { status: 422 });
  return NextResponse.json({ ok: true });
}
