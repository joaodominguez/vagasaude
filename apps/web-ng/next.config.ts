import { execFileSync } from "node:child_process";
import type { NextConfig } from "next";

/**
 * Cache-Control for anonymous HTML (Cloudflare).
 * - s-maxage: the edge may serve for 10 min without asking the origin
 * - stale-while-revalidate: the edge serves stale while it revalidates
 * /jobs (listing with searchParams) is left out on purpose.
 * Any Cloudflare Cache Rule (not set up yet) should respect this s-maxage and exclude RSC requests without _rsc.
 */
const PUBLIC_HTML_CACHE =
  "public, s-maxage=600, stale-while-revalidate=600";

/**
 * Deployment id = short commit SHA. In a tab opened before a deploy, Next compares this id with the RSC
 * response and does a full reload (instead of mixing old JS with a new payload); assets carry ?dpl=<id>
 * and RSC responses the x-nextjs-deployment-id header. The build runs with `env -i` (no variables), so it
 * comes from git. If git fails it stays undefined: back to buildId only, never a random value.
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
  // Articles (guides) are read from disk at runtime (ISR): include them in the standalone bundle.
  outputFileTracingIncludes: {
    "/*": ["./content/news/**/*"],
  },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/",
        headers: [{ key: "Cache-Control", value: PUBLIC_HTML_CACHE }],
      },
      {
        source: "/jobs/:slug",
        headers: [{ key: "Cache-Control", value: PUBLIC_HTML_CACHE }],
      },
      {
        source: "/jobs/:slug/:district",
        headers: [{ key: "Cache-Control", value: PUBLIC_HTML_CACHE }],
      },
    ];
  },
};

export default nextConfig;
