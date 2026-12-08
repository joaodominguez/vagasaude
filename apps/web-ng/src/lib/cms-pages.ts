import { parse as parseYaml } from "yaml";
import { cmsPagesFlag, createCmsSource } from "@/lib/cms-content";
import { getLegal } from "@/lib/legal-data";
import { QUASE_PORTALS } from "@/lib/legal";
import { SITE_NAME, SITE_URL } from "@/lib/seo";

/**
 * Fixed pages and portals read from the CMS (only with CMS_PAGES=1; off = the site uses the JSX in the code).
 * Contrato: GET {CMS_URL}/api/site-content/pages?tenant= -> { updatedAt, version, pages: [{ slug, md, updatedAt }] }.
 * The md has YAML front matter + a Markdown body with {{var}}, {{#each portals}}, {{#if}} placeholders and components.
 * This module has no React: placeholders + front matter. Rendering to JSX is in cms-pages-render.tsx.
 */
export const PAGE_SLUGS: readonly string[] = [
  "chi-siamo",
  "privacy",
  "cookie",
  "note-legali",
  "come-funziona",
  "contatti",
  "come-raccogliamo-le-offerte",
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
};

function fail(message: string): never {
  throw new Error(message);
}

function str(v: unknown) {
  return typeof v === "string" ? v.trim() : "";
}

export function parsePageMd(file: string, raw: string): { fm: PageFrontmatter; body: string } {
  const match = raw.replace(/^﻿/, "").match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) fail(`${file}: YAML front matter (---) is missing`);
  let data: Record<string, unknown>;
  try {
    data = (parseYaml(match[1], { schema: "core" }) ?? {}) as Record<string, unknown>;
  } catch (error) {
    return fail(`${file}: invalid YAML (${(error as Error).message})`);
  }
  const slug = str(data.slug);
  const expected = file.replace(/\.md$/, "");
  if (slug !== expected) fail(`${file}: "slug" must match the file name (${expected})`);
  if (!PAGE_SLUGS.includes(slug)) fail(`${file}: unknown page on this site: ${slug}`);
  const title = str(data.title);
  const metaTitle = str(data.metaTitle);
  const metaDescription = str(data.metaDescription);
  if (!title) fail(`${file}: "title" is missing`);
  if (!metaTitle) fail(`${file}: "metaTitle" is missing`);
  if (!metaDescription) fail(`${file}: "metaDescription" is missing`);
  const route = str(data.route) || `/${slug}`;
  if (route !== `/${slug}`) fail(`${file}: "route" must be /${slug}`);
  const body = match[2];
  if (!body.trim()) fail(`${file}: empty body`);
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
      ogTitle: str(data.ogTitle) || `${metaTitle} | ${SITE_NAME}`,
    },
    body,
  };
}

// ---------------------------------------------------------------------------
// Partner portals (for {{#each portals}} and anywhere else that lists the portals)

export type Portal = { area: string; country: string; name: string; url: string; vertical?: string; market?: string };

const AREA: Record<string, string> = { saude: "Health", educacao: "Education" };
const COUNTRY: Record<string, string> = { it: "Italy", pt: "Portugal", br: "Brazil", es: "Spain" };

function parsePortals(body: unknown): Portal[] {
  const list = (body as { portals?: unknown } | null)?.portals;
  if (!Array.isArray(list)) throw new Error("portal list invalid");
  const items = (list as Array<Record<string, unknown>>)
    .filter((p) => p && p.public === true)
    .map((p) => ({ p, order: typeof p.order === "number" ? p.order : 0 }))
    .sort((a, b) => a.order - b.order)
    .map(({ p }) => {
      const area = AREA[String(p.vertical)];
      const country = COUNTRY[String(p.market)];
      const name = str(p.brandName);
      const url = str(p.url);
      if (!area || !country || !name || !/^https:\/\//.test(url)) throw new Error(`invalid portal: ${str(p.slug) || "?"}`);
      return { area, country, name, url, vertical: String(p.vertical), market: String(p.market) };
    });
  if (items.length === 0) throw new Error("no public portal");
  return items;
}

const portalsSource = createCmsSource<Portal[]>({
  name: "portals",
  endpoint: "/api/site-config/portals",
  tenant: false,
  parse: parsePortals,
  flag: cmsPagesFlag,
});

/** Portals: CMS (memory -> disk) with CMS_PAGES=1, otherwise (or without a copy) QUASE_PORTALS from the code. */
export function getPortals(): readonly Portal[] {
  const cms = portalsSource.read();
  return cms ? orderForSite(cms) : QUASE_PORTALS;
}

/**
 * The CMS list has a single order for all sites. In the code each site lists, within each country, its own
 * vertical first (Health first for the health site, Education first for the education site). This reproduces that: countries in CMS order and,
 * within each country, the vertical of the current portal (url === SITE_URL) first; the site's own country comes first.
 */
function orderForSite(list: Portal[]): Portal[] {
  const current = list.find((p) => p.url === SITE_URL);
  if (!current?.vertical) return list;
  // the site's own country first (as in QUASE_PORTALS in the code), then the others in CMS order
  const markets = [...new Set([current.market, ...list.map((p) => p.market)])];
  return markets.flatMap((m) => {
    const inMarket = list.filter((p) => p.market === m);
    return [...inMarket.filter((p) => p.vertical === current.vertical), ...inMarket.filter((p) => p.vertical !== current.vertical)];
  });
}
export const refreshPortals = portalsSource.refresh;

// ---------------------------------------------------------------------------
// Pages

function parsePages(body: unknown): CmsPageRaw[] {
  const list = (body as { pages?: unknown } | null)?.pages;
  if (!Array.isArray(list) || list.length === 0) throw new Error("page list empty or invalid");
  const seen = new Set<string>();
  const out: CmsPageRaw[] = [];
  for (const item of list as Array<Record<string, unknown>>) {
    const slug = item?.slug;
    const md = item?.md;
    if (typeof slug !== "string" || typeof md !== "string" || !slug || !md) throw new Error("page without slug/md");
    if (seen.has(slug)) throw new Error(`duplicate slug: ${slug}`);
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

/** Raw md of a CMS page (memory -> disk) or null. */
export function cmsPageRaw(slug: string): CmsPageRaw | null {
  return pagesSource.read()?.find((p) => p.slug === slug) ?? null;
}
export const logPages = pagesSource.log;

// ---------------------------------------------------------------------------
// Placeholders

export type Vars = Record<string, string>;

/** Built-in components: the placeholder becomes this token and the render swaps it for the real component. */
export const COMPONENT_TOKENS: Record<string, string> = {
  cookie_settings_button: "CMSCOMPcookiesettingsbuttonEND",
  /** L2: list of today's sources by type (a paragraph on its own in the Markdown); supplied by the page. */
  sources_list: "CMSCOMPsourceslistEND",
};

export function siteVars(counts: { jobs: string; sources: string; regions: string }): Vars {
  const l = getLegal();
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
    "parent_brand.name": l.parentBrand.name,
    "parent_brand.url": l.parentBrand.url,
    "parent_brand.tax_id": l.parentBrand.taxId,
    jobs_count: counts.jobs,
    sources_count: counts.sources,
    regions_count: counts.regions,
  };
  for (const [name, token] of Object.entries(COMPONENT_TOKENS)) vars[name] = token;
  return vars;
}

/** Values go into the Markdown as literal text: escape whatever Markdown would interpret. */
function mdEscape(value: string) {
  return value.replace(/[\\`*_[\]<>&~|]/g, "\\$&");
}

function lookup(vars: Vars, name: string): string {
  if (!Object.prototype.hasOwnProperty.call(vars, name)) throw new Error(`unknown placeholder: {{${name}}}`);
  return vars[name];
}

function expandScalar(text: string, vars: Vars): string {
  // {{#if x}} ... {{else}} ... {{/if}} on a line of its own (removes the tag lines)
  const standalone = /^[ \t]*\{\{#if ([\w.]+)\}\}[ \t]*\n([\s\S]*?)^[ \t]*\{\{\/if\}\}[ \t]*(?:\n|$)/gm;
  text = text.replace(standalone, (_m, name: string, inner: string) => (lookup(vars, name) ? inner : ""));
  // {{#if x}}a{{else}}b{{/if}} within a line
  const inline = /\{\{#if ([\w.]+)\}\}([\s\S]*?)(?:\{\{else\}\}([\s\S]*?))?\{\{\/if\}\}/g;
  text = text.replace(inline, (_m, name: string, a: string, b?: string) => (lookup(vars, name) ? a : (b ?? "")));
  return text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_m, name: string) => {
    const value = lookup(vars, name);
    return value.startsWith("CMSCOMP") ? value : mdEscape(value);
  });
}

/** Resolves {{#each portals}}, {{#if}} and {{var}}. Throws on an unknown placeholder or an unclosed syntax. */
export function expandTemplate(body: string, vars: Vars, portals: readonly Portal[]): string {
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
  if (leftover) throw new Error(`invalid placeholder or block: ${leftover[0]}`);
  return out;
}
