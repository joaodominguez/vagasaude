import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // /vagas?… = pesquisa/filtros (noindex): não gastar rastreio do Google.
        disallow: ["/admin/", "/api/", "/vagas?"],
      },
      {
        // 12/12: rajada de ~6 pedidos/s pendurou a app (o proxy.ts também limita com 429).
        userAgent: "PerplexityBot",
        allow: "/",
        disallow: ["/admin/", "/api/", "/vagas?"],
        crawlDelay: 2,
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
