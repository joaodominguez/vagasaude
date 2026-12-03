import { execFileSync } from "node:child_process";
import type { NextConfig } from "next";

/**
 * Cache-Control para HTML anónimo (Cloudflare).
 * - s-maxage: edge pode servir 10 min sem bater na origem (= revalidate das páginas;
 *   a origem só regenera de 10 em 10 min, por isso 2 min só repetia a mesma página)
 * - stale-while-revalidate: edge serve stale enquanto revalida
 * /vagas (listagem com searchParams) fica de fora de propósito.
 * Em CF: Cache Rule "Eligible for cache" em GET HTML de / e /vagas/* se o
 * plano não cachear HTML por defeito; bypass Cookie / Authorization.
 */
const PUBLIC_HTML_CACHE =
  "public, s-maxage=600, stale-while-revalidate=600";

/**
 * Id do deploy = SHA curto do commit. Num separador aberto antes de um deploy, o Next compara este id
 * com o da resposta RSC e faz um recarregamento completo (em vez de misturar JS antigo com payload novo);
 * os assets passam a levar ?dpl=<id> e as respostas RSC o header x-nextjs-deployment-id.
 * O build corre com `env -i` (sem variaveis), por isso vem do git. Se o git falhar fica undefined:
 * volta ao comportamento anterior (so o buildId), nunca um valor aleatorio (o config e avaliado varias vezes).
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
  // Artigos de notícias são lidos do disco em runtime (ISR): incluir no bundle standalone.
  outputFileTracingIncludes: {
    "/*": ["./content/noticias/**/*"],
  },
  poweredByHeader: false,
  async redirects() {
    return [
      { source: "/artigos", destination: "/noticias/categoria/guias", permanent: true },
      { source: "/artigos/:slug", destination: "/noticias/:slug", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        // Logos de partners (nomes sem hash): cache de 1 dia no navegador e no edge (Cloudflare 1015 a 02/12).
        source: "/partners/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
      {
        source: "/",
        headers: [{ key: "Cache-Control", value: PUBLIC_HTML_CACHE }],
      },
      {
        source: "/vagas/:slug",
        headers: [{ key: "Cache-Control", value: PUBLIC_HTML_CACHE }],
      },
      {
        source: "/vagas/:slug/:district",
        headers: [{ key: "Cache-Control", value: PUBLIC_HTML_CACHE }],
      },
    ];
  },
};

export default nextConfig;
