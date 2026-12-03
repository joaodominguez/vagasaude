import fs from "node:fs";
import path from "node:path";

/**
 * Media do CMS (imagens dos artigos: /media/noticias/<tenant>/<ficheiro>), só leitura a partir de CMS_MEDIA_DIR
 * (em produção /var/www/cms/media). Sem CMS_MEDIA_DIR a rota está desligada (404).
 * Só extensões de imagem, sem path traversal (nem por symlink).
 */
export const dynamic = "force-dynamic";

const TYPES: Record<string, string> = {
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".avif": "image/avif",
};

const notFound = () => new Response("Not found", { status: 404 });

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const dir = process.env.CMS_MEDIA_DIR;
  if (!dir) return notFound();
  const segments = (await params).path ?? [];
  if (segments.length === 0) return notFound();
  // O Next já descodifica os segmentos: recusa tudo o que não seja um nome simples
  if (segments.some((s) => !s || s === "." || s === ".." || /[\\/\0]/.test(s))) return notFound();
  const type = TYPES[path.extname(segments[segments.length - 1]).toLowerCase()];
  if (!type) return notFound();
  try {
    const root = fs.realpathSync(path.resolve(dir));
    const file = fs.realpathSync(path.resolve(root, ...segments));
    if (!file.startsWith(root + path.sep)) return notFound();
    if (!fs.statSync(file).isFile()) return notFound();
    const data = await fs.promises.readFile(file);
    return new Response(new Uint8Array(data), {
      headers: {
        "content-type": type,
        "content-length": String(data.length),
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return notFound();
  }
}
