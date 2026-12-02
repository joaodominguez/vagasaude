import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { validatePageMd } from "@/lib/cms-pages-render";

/**
 * Llamado por el CMS antes de guardar una página fija: POST http://127.0.0.1:<porta>/api/pages/validate
 * con Authorization: Bearer <CMS_INGEST_TOKEN> y cuerpo { md, file: "<slug>.md" }.
 * 200 { ok: true } si el .md pasa el render completo del sitio (frontmatter, marcadores conocidos, componentes); 422 { ok: false, error } si no.
 * Sin CMS_INGEST_TOKEN la ruta está apagada (404). No lee ni escribe ficheros.
 */
export const dynamic = "force-dynamic";

const MAX_BYTES = 1_000_000;
const FILE_RE = /^[a-z0-9][a-z0-9-]*\.md$/;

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
  if (text.length > MAX_BYTES) {
    return NextResponse.json({ ok: false, error: "página demasiado grande" }, { status: 413 });
  }
  let body: { md?: unknown; file?: unknown } | null = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  const md = typeof body?.md === "string" ? body.md : "";
  const file = typeof body?.file === "string" ? body.file : "";
  if (!md || !FILE_RE.test(file)) {
    return NextResponse.json({ ok: false, error: "solicitud no válida: se necesitan md y file (<slug>.md)" }, { status: 400 });
  }
  const error = validatePageMd(file, md);
  if (error) return NextResponse.json({ ok: false, error }, { status: 422 });
  return NextResponse.json({ ok: true });
}
