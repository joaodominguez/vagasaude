import { parse as parseYaml } from "yaml";
import { cmsPagesFlag, createCmsSource } from "@/lib/cms-content";
import { getLegal } from "@/lib/legal-data";
import { SITE_NAME, SITE_URL } from "@/lib/seo";

/**
 * Páginas fixas lidas do CMS (só com CMS_PAGES=1; desligado = o site usa o JSX do código).
 * Contrato: GET {CMS_URL}/api/site-content/pages?tenant= -> { updatedAt, version, pages: [{ slug, md, updatedAt }] }.
 * O md tem frontmatter YAML + corpo Markdown com marcadores {{var}}, {{#if}} e componentes.
 * Este módulo não tem React: marcadores + frontmatter. O render para JSX está em cms-pages-render.tsx.
 */
export const PAGE_SLUGS: readonly string[] = ["como-funciona", "privacidade", "contato"];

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
  cookie_settings_button: "CMSCOMPcookiesettingsbuttonEND",
};

export function siteVars(): Vars {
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
    // sem marca-mãe (o BR não tem): vazios, para um {{#if parent_brand.name}} dar falso
    "parent_brand.name": l.parentBrand?.name ?? "",
    "parent_brand.url": l.parentBrand?.url ?? "",
    "parent_brand.tax_id": l.parentBrand?.taxId ?? "",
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

/** Resolve {{#if}} e {{var}}. Lança em marcador desconhecido ou sintaxe por fechar. */
export function expandTemplate(body: string, vars: Vars): string {
  const out = expandScalar(body, vars);
  const leftover = /\{\{[^}]*\}?\}?/.exec(out);
  if (leftover) throw new Error(`marcador ou bloco inválido: ${leftover[0]}`);
  return out;
}
