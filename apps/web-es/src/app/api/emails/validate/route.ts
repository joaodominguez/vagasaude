import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { validateEmailTemplate } from "@/lib/cms-emails-validate";

/**
 * Llamado por el CMS antes de guardar una plantilla de email: POST http://127.0.0.1:<puerto>/api/emails/validate
 * con Authorization: Bearer <CMS_INGEST_TOKEN> y cuerpo { key, subject, html, text }.
 * Hace el render real de esa plantilla con datos de ejemplo (1 y 3 vacantes, filtros, caracteres especiales). NO envía nada.
 * 200 { ok: true }; 422 { ok: false, error } con un mensaje legible; 401 sin clave válida; 404 sin CMS_INGEST_TOKEN (ruta apagada).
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
  if (text.length > MAX_BYTES) return NextResponse.json({ ok: false, error: "plantilla demasiado grande" }, { status: 413 });
  let body: { key?: unknown; subject?: unknown; html?: unknown; text?: unknown } | null = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ ok: false, error: "solicitud no válida: se necesita JSON { key, subject, html, text }" }, { status: 400 });
  }
  const error = validateEmailTemplate({ key: body.key, subject: body.subject, html: body.html, text: body.text });
  if (error) return NextResponse.json({ ok: false, error }, { status: 422 });
  return NextResponse.json({ ok: true });
}
