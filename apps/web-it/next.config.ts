import { execFileSync } from "node:child_process";
import type { NextConfig } from "next";

/**
 * Cache-Control per HTML anonimo (Cloudflare).
 * - s-maxage: l edge puo servire 10 min senza interrogare l origine (come PT/BR, 2026-11-12)
 * - stale-while-revalidate: l edge serve stale mentre rivalida
 * /offerte (elenco con searchParams) resta fuori di proposito.
 * In CF (zona offertesanita.it, 2026-11-12): Cache Rule su /, /offerte/*, /aziende, /aziende/*,
 * /dati, che rispetta questo s-maxage ed esclude le richieste RSC senza _rsc.
 */
const PUBLIC_HTML_CACHE =
  "public, s-maxage=600, stale-while-revalidate=600";

/**
 * Id do deploy = SHA curto do commit. Num separador aberto antes de um deploy, o Next compara este id
 * com o da resposta RSC e faz um recarregamento completo (em vez de misturar JS antigo com payload novo);
 * os assets passam a levar ?dpl=<id> e as respostas RSC o header x-nextjs-deployment-id.
 * O build corre com `env -i` (sem variáveis), por isso vem do git. Se o git falhar fica undefined:
 * volta ao comportamento anterior (só o buildId), nunca um valor aleatório (o config é avaliado várias vezes).
 */
function deploymentId(): string | undefined {
  const fromEnv = process.env.DEPLOYMENT_ID?.trim();
  if (fromEnv) return fromEnv;
  try {
    const sha = execFileSync("git", ["rev-parse", "--short", "HEAD"], {
      cwd: __dirname,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return /^[0-9a-f]{7,40}$/.test(sha) ? sha : undefined;
  } catch {
    return undefined;
  }
}

const nextConfig: NextConfig = {
  output: "standalone",
  deploymentId: deploymentId(),
  // Gli articoli (notizie/guide) si leggono dal disco in runtime (ISR): includerli nel bundle standalone.
  outputFileTracingIncludes: {
    "/*": ["./content/notizie/**/*"],
  },
  poweredByHeader: false,
  async headers() {
    return [
      {
        // Loghi dei partner (nomi senza hash): cache di 1 giorno nel browser e nell'edge (Cloudflare 1015 a 02/12).
        source: "/partners/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
      {
        source: "/",
        headers: [{ key: "Cache-Control", value: PUBLIC_HTML_CACHE }],
      },
      {
        source: "/offerte/:slug",
        headers: [{ key: "Cache-Control", value: PUBLIC_HTML_CACHE }],
      },
      {
        source: "/offerte/:slug/:district",
        headers: [{ key: "Cache-Control", value: PUBLIC_HTML_CACHE }],
      },
    ];
  },
};

export default nextConfig;
