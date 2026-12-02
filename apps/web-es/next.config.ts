import { execFileSync } from "node:child_process";
import type { NextConfig } from "next";

/**
 * Cache-Control para HTML anónimo (Cloudflare).
 * - s-maxage: edge pode servir 2 min sem bater na origem
 * - stale-while-revalidate: edge serve stale enquanto revalida
 * /vagas (listagem com searchParams) fica de fora de propósito.
 * Em CF: Cache Rule "Eligible for cache" em GET HTML de / e /vagas/* se o
 * plano não cachear HTML por defeito; bypass Cookie / Authorization.
 * Ver docs/ARQUITETURA.md § Cloudflare Cache Rules.
 */
const PUBLIC_HTML_CACHE =
  "public, s-maxage=120, stale-while-revalidate=600";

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
  // Los artículos de noticias se leen del disco en runtime (ISR): incluir en el bundle standalone.
  outputFileTracingIncludes: {
    "/*": ["./content/noticias/**/*"],
  },
  poweredByHeader: false,
  async headers() {
    return [
      {
        // Logos de partners (nombres sin hash): caché de 1 día en el navegador y en el edge (Cloudflare 1015 el 02/12).
        source: "/partners/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
      {
        source: "/",
        headers: [{ key: "Cache-Control", value: PUBLIC_HTML_CACHE }],
      },
      {
        source: "/empleo/:slug",
        headers: [{ key: "Cache-Control", value: PUBLIC_HTML_CACHE }],
      },
      {
        source: "/empleo/:slug/:district",
        headers: [{ key: "Cache-Control", value: PUBLIC_HTML_CACHE }],
      },
    ];
  },
};

export default nextConfig;
