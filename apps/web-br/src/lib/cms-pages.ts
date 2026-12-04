import { parse as parseYaml } from "yaml";
import { cmsPagesFlag, createCmsSource } from "@/lib/cms-content";
import { getLegal } from "@/lib/legal-data";
import { PARENT_BRAND, QUASE_PORTALS } from "@/lib/legal-owner";
import { SITE_NAME, SITE_URL } from "@/lib/seo";

/**
 * Páginas fixas lidas do CMS (só com CMS_PAGES=1; desligado = o site usa o JSX do código).
 * Contrato: GET {CMS_URL}/api/site-content/pages?tenant= -> { updatedAt, version, pages: [{ slug, md, updatedAt }] }.
 * O md tem frontmatter YAML + corpo Markdown com marcadores {{var}}, {{#each portals}}, {{#if}} e componentes.
 * Este módulo não tem React: marcadores + frontmatter. O render para JSX está em cms-pages-render.tsx.
 */
export const PAGE_SLUGS: readonly string[] = [
  "como-funciona",
  "privacidade",
  "contato",
  "sobre-nos",
  "como-recolhemos-as-vagas",
];

export type CmsPageRaw = { slug: string; md: string };
export type PageFrontmatter = {
  slug: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  noindex: boolean;
  kicker: string;
  route: string;
  canonical: string;
  ogTitle: string;
  /** O frontmatter trazia ogTitle (sem ele, a página pode não ter openGraph próprio: ver cms-pages-render). */
  ogTitleGiven: boolean;
  /** "index,follow" etc.; vazio = o que a página tem por defeito */
  robots: string;
  /** true = links externos abrem em novo separador; undefined = por defeito da página */
  externalLinksNewTab?: boolean;
};

function fail(message: string): never {
  throw new Error(message);
}

function str(v: unknown) {
  return typeof v === "string" ? v.trim() : "";
}

export function parsePageMd(file: string, raw: string): { fm: PageFrontmatter; body: string } {
  const match = raw.replace(/^﻿/, "").match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) fail(`${file}: falta o frontmatter YAML (---)`);
  let data: Record<string, unknown>;
  try {
    data = (parseYaml(match[1], { schema: "core" }) ?? {}) as Record<string, unknown>;
  } catch (error) {
    return fail(`${file}: YAML inválido (${(error as Error).message})`);
  }
  const slug = str(data.slug);
  const expected = file.replace(/\.md$/, "");
  if (slug !== expected) fail(`${file}: "slug" tem de coincidir com o nome do ficheiro (${expected})`);
  if (!PAGE_SLUGS.includes(slug)) fail(`${file}: página desconhecida neste site: ${slug}`);
  const title = str(data.title);
  const metaTitle = str(data.metaTitle);
  const metaDescription = str(data.metaDescription);
  if (!title) fail(`${file}: falta "title"`);
  if (!metaTitle) fail(`${file}: falta "metaTitle"`);
  if (!metaDescription) fail(`${file}: falta "metaDescription"`);
  const route = str(data.route) || `/${slug}`;
  if (route !== `/${slug}`) fail(`${file}: "route" tem de ser /${slug}`);
  const body = match[2];
  if (!body.trim()) fail(`${file}: corpo vazio`);
  return {
    fm: {
      slug,
      title,
      metaTitle,
      metaDescription,
      noindex: data.noindex === true,
      kicker: str(data.kicker),
      route,
      canonical: str(data.canonical) || route,
      ogTitleGiven: !!str(data.ogTitle),
      ogTitle: str(data.ogTitle) || `${metaTitle} | ${SITE_NAME}`,
      robots: str(data.robots),
      externalLinksNewTab: typeof data.externalLinksNewTab === "boolean" ? data.externalLinksNewTab : undefined,
    },
    body,
  };
}

// ---------------------------------------------------------------------------
// Portais Quase (para {{#each portals}} e para qualquer outro lugar que liste os portais)

export type Portal = { area: string; country: string; name: string; url: string; vertical?: string; market?: string };

const AREA: Record<string, string> = { saude: "Saúde", educacao: "Educação" };
const COUNTRY: Record<string, string> = { it: "Itália", pt: "Portugal", br: "Brasil", es: "Espanha" };

function parsePortals(body: unknown): Portal[] {
  const list = (body as { portals?: unknown } | null)?.portals;
  if (!Array.isArray(list)) throw new Error("lista de portais inválida");
  const items = (list as Array<Record<string, unknown>>)
    .filter((p) => p && p.public === true)
    .map((p) => ({ p, order: typeof p.order === "number" ? p.order : 0 }))
    .sort((a, b) => a.order - b.order)
    .map(({ p }) => {
      const area = AREA[String(p.vertical)];
      const country = COUNTRY[String(p.market)];
      const name = str(p.brandName);
      const url = str(p.url);
      if (!area || !country || !name || !/^https:\/\//.test(url)) throw new Error(`portal inválido: ${str(p.slug) || "?"}`);
      return { area, country, name, url, vertical: String(p.vertical), market: String(p.market) };
    });
  if (items.length === 0) throw new Error("nenhum portal público");
  return items;
}

const portalsSource = createCmsSource<Portal[]>({
  name: "portals",
  endpoint: "/api/site-config/portals",
  tenant: false,
  parse: parsePortals,
  flag: cmsPagesFlag,
});

/** Reserva no código: os mesmos 8 portais, com os rótulos em pt-BR. */
const CODE_PORTALS: Portal[] = QUASE_PORTALS.map((p) => ({ ...p, area: AREA[p.vertical], country: COUNTRY[p.market] }));

/** Portais Quase: CMS (memória -> disco) com CMS_PAGES=1, senão (ou sem cópia) QUASE_PORTALS do código. */
export function getPortals(): readonly Portal[] {
  return orderForSite(portalsSource.read() ?? CODE_PORTALS);
}

/**
 * A lista do CMS tem uma só ordem para todos os sites. Cada site lista primeiro o seu país e, dentro de cada país,
 * primeiro o seu próprio vertical (portal atual: url === SITE_URL); os outros países pela ordem da lista.
 */
function orderForSite(list: Portal[]): Portal[] {
  const current = list.find((p) => p.url === SITE_URL);
  if (!current?.vertical) return list;
  const markets = [...new Set([current.market, ...list.map((p) => p.market)])];
  return markets.flatMap((m) => {
    const inMarket = list.filter((p) => p.market === m);
    return [...inMarket.filter((p) => p.vertical === current.vertical), ...inMarket.filter((p) => p.vertical !== current.vertical)];
  });
}
export const refreshPortals = portalsSource.refresh;

// ---------------------------------------------------------------------------
// Páginas

function parsePages(body: unknown): CmsPageRaw[] {
  const list = (body as { pages?: unknown } | null)?.pages;
  if (!Array.isArray(list) || list.length === 0) throw new Error("lista de páginas vazia ou inválida");
  const seen = new Set<string>();
  const out: CmsPageRaw[] = [];
  for (const item of list as Array<Record<string, unknown>>) {
    const slug = item?.slug;
    const md = item?.md;
    if (typeof slug !== "string" || typeof md !== "string" || !slug || !md) throw new Error("página sem slug/md");
    if (seen.has(slug)) throw new Error(`slug duplicado: ${slug}`);
    seen.add(slug);
    out.push({ slug, md });
  }
  return out;
}

const pagesSource = createCmsSource<CmsPageRaw[]>({
  name: "pages",
  endpoint: "/api/site-content/pages",
  tenant: true,
  parse: parsePages,
  flag: cmsPagesFlag,
});

export const refreshPages = pagesSource.refresh;
export const cmsPagesEnabled = pagesSource.enabled;

/** md bruto de uma página do CMS (memória -> disco) ou null. */
export function cmsPageRaw(slug: string): CmsPageRaw | null {
  return pagesSource.read()?.find((p) => p.slug === slug) ?? null;
}
export const logPages = pagesSource.log;

// ---------------------------------------------------------------------------
// Marcadores

export type Vars = Record<string, string>;

/** Componentes embutidos: o marcador vira este token e o render troca-o pelo componente real. */
export const COMPONENT_TOKENS: Record<string, string> = {
  /** L2: lista das fontes de hoje por tipo (parágrafo sozinho no Markdown); fornecida pela página. */
  sources_list: "CMSCOMPsourceslistEND",
  cookie_settings_button: "CMSCOMPcookiesettingsbuttonEND",
};

export type Counts = { jobs: string; sources: string; regions: string };

export function siteVars(counts: Counts = { jobs: "0", sources: "0", regions: "0" }): Vars {
  const l = getLegal();
  // a marca-mãe do código serve de reserva (o texto «Quem está por trás» precisa dela mesmo que o CMS não a traga)
  const parent = l.parentBrand ?? PARENT_BRAND;
  const vars: Vars = {
    site_name: SITE_NAME,
    site_domain: SITE_URL.replace("https://", ""),
    "legal_owner.name": l.owner.name,
    "legal_owner.tax_id": l.owner.taxId,
    "legal_owner.address": l.owner.address,
    "legal_owner.brand": l.owner.brand,
    "legal_owner.email": l.owner.email,
    "legal_owner.privacy_email": l.owner.privacyEmail,
    "legal_owner.registry": l.owner.registry,
    "legal_owner.phone": l.owner.phone,
    legal_last_updated: l.lastUpdated,
    log_retention: l.logRetention,
    unconfirmed_retention: l.unconfirmedRetention,
    "parent_brand.name": parent.name,
    "parent_brand.url": parent.url,
    "parent_brand.tax_id": parent.taxId,
    jobs_count: counts.jobs,
    sources_count: counts.sources,
    regions_count: counts.regions,
  };
  for (const [name, token] of Object.entries(COMPONENT_TOKENS)) vars[name] = token;
  return vars;
}

/** Os valores entram no Markdown como texto literal: escapa o que o Markdown interpretaria. */
function mdEscape(value: string) {
  return value.replace(/[\\`*_[\]<>&~|]/g, "\\$&");
}

function lookup(vars: Vars, name: string): string {
  if (!Object.prototype.hasOwnProperty.call(vars, name)) throw new Error(`marcador desconhecido: {{${name}}}`);
  return vars[name];
}

function expandScalar(text: string, vars: Vars): string {
  // {{#if x}} ... {{else}} ... {{/if}} numa linha só dela (apaga as linhas das etiquetas)
  const standalone = /^[ \t]*\{\{#if ([\w.]+)\}\}[ \t]*\n([\s\S]*?)^[ \t]*\{\{\/if\}\}[ \t]*(?:\n|$)/gm;
  text = text.replace(standalone, (_m, name: string, inner: string) => (lookup(vars, name) ? inner : ""));
  // {{#if x}}a{{else}}b{{/if}} dentro de uma linha
  const inline = /\{\{#if ([\w.]+)\}\}([\s\S]*?)(?:\{\{else\}\}([\s\S]*?))?\{\{\/if\}\}/g;
  text = text.replace(inline, (_m, name: string, a: string, b?: string) => (lookup(vars, name) ? a : (b ?? "")));
  return text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_m, name: string) => {
    const value = lookup(vars, name);
    return value.startsWith("CMSCOMP") ? value : mdEscape(value);
  });
}

/** Resolve {{#each portals}}, {{#if}} e {{var}}. Lança em marcador desconhecido ou sintaxe por fechar. */
export function expandTemplate(body: string, vars: Vars, portals: readonly Portal[] = []): string {
  const each = /^[ \t]*\{\{#each portals\}\}[ \t]*\n([\s\S]*?)^[ \t]*\{\{\/each\}\}[ \t]*(?:\n|$)/gm;
  let out = body.replace(each, (_m, inner: string) =>
    portals
      .map((portal) =>
        expandScalar(inner, {
          ...vars,
          "portal.area": portal.area,
          "portal.country": portal.country,
          "portal.name": portal.name,
          "portal.url": portal.url,
          "portal.is_current": portal.url === SITE_URL ? "1" : "",
        }),
      )
      .join(""),
  );
  out = expandScalar(out, vars);
  const leftover = /\{\{[^}]*\}?\}?/.exec(out);
  if (leftover) throw new Error(`marcador ou bloco inválido: ${leftover[0]}`);
  return out;
}
