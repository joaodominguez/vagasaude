import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { validatePageMd } from "@/lib/cms-pages-render";

/**
 * Chamado pelo CMS antes de gravar uma página fixa: POST http://127.0.0.1:<porta>/api/pages/validate
 * com Authorization: Bearer <CMS_INGEST_TOKEN> e corpo { md, file: "<slug>.md" }.
 * 200 { ok: true } se o .md passa o render completo do site (frontmatter, marcadores conhecidos, componentes); 422 { ok: false, error } se não.
 * Sem CMS_INGEST_TOKEN a rota está desligada (404). Não lê nem escreve ficheiros.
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
    return NextResponse.json({ ok: false, error: "pedido inválido: são necessários md e file (<slug>.md)" }, { status: 400 });
  }
  const error = validatePageMd(file, md);
  if (error) return NextResponse.json({ ok: false, error }, { status: 422 });
  return NextResponse.json({ ok: true });
}
