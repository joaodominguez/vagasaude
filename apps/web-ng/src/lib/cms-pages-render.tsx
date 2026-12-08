import type { Metadata } from "next";
import Link from "next/link";
import { createElement, Fragment, type ReactNode } from "react";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import { CookieSettingsButton } from "@/components/cookie-settings-button";
import {
  cmsPageRaw,
  COMPONENT_TOKENS,
  expandTemplate,
  getPortals,
  logPages,
  parsePageMd,
  siteVars,
  type PageFrontmatter,
} from "@/lib/cms-pages";
import { getJobs } from "@/lib/jobs-data";
import { SITE_NAME } from "@/lib/seo";
import { LOCALE } from "@/lib/format";
import { districts } from "@/lib/taxonomies";

/**
 * Render of the fixed CMS pages: Markdown -> hast -> React elements (no raw HTML) with the same tags and classes
 * as the JSX of the pages. Only with CMS_PAGES=1; if the CMS page is missing or invalid, the route uses the JSX in the code.
 */

type HastNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

/** What Markdown cannot express but the JSX has: the <article> class and the attributes of external links, per page. */
type Layout = { article: string; externalBlank: boolean; robotsExplicit: boolean; howto?: boolean };
const NARROW = "prose-page mx-auto max-w-3xl";
const LAYOUT: Record<string, Layout> = {
  "chi-siamo": { article: NARROW, externalBlank: false, robotsExplicit: false },
  "come-funziona": { article: NARROW, externalBlank: false, robotsExplicit: false, howto: true },
  privacy: { article: "prose-page", externalBlank: true, robotsExplicit: true },
  cookie: { article: "prose-page", externalBlank: true, robotsExplicit: true },
  "note-legali": { article: "prose-page", externalBlank: true, robotsExplicit: true },
  contatti: { article: "prose-page", externalBlank: true, robotsExplicit: true },
  "come-raccogliamo-le-offerte": { article: NARROW, externalBlank: false, robotsExplicit: false },
};

/** Class of the embedded cookie settings button (each site's JSX uses its own). */
const COOKIE_BUTTON_CLASS = "link-button";
const OL_CLASS = "mt-4 list-decimal space-y-3 pl-5 text-[0.98rem] leading-7 text-muted";
const FAQ_H3 = "text-lg font-extrabold tracking-[-0.02em]";
const FAQ_P = "mt-1.5 text-[0.98rem] leading-7 text-muted";

// ---------------------------------------------------------------------------
// Markdown -> hast

/** CMS Markdown does not pass HTML: a loose `<ID>` in the text stays text (as in the JSX) and is never HTML. */
function htmlAsText() {
  return (tree: unknown) => {
    const walk = (node: { type: string; value?: string; children?: unknown[] }) => {
      if (node.type === "html") node.type = "text";
      for (const child of node.children ?? []) walk(child as typeof node);
    };
    walk(tree as { type: string; children?: unknown[] });
  };
}

const processor = unified().use(remarkParse).use(remarkGfm).use(htmlAsText).use(remarkRehype);

function toHast(markdown: string): HastNode {
  return processor.runSync(processor.parse(markdown)) as unknown as HastNode;
}

// ---------------------------------------------------------------------------
// hast -> React

function isEl(node: HastNode | undefined, tag: string) {
  return node?.type === "element" && node.tagName === tag;
}

function isButtonPara(node: HastNode | undefined) {
  if (!isEl(node, "p")) return false;
  const kids = node!.children ?? [];
  return kids.length === 1 && isEl(kids[0], "a") && String(kids[0].properties?.href ?? "").startsWith("/");
}

/** components: block placeholder (a paragraph with only the token) -> React node supplied by the page (e.g. sources_list). */
type Ctx = { layout: Layout; key: number; components?: Record<string, ReactNode> };

function next(ctx: Ctx) {
  return ctx.key++;
}

function mapChildren(children: HastNode[] | undefined, ctx: Ctx, parent?: HastNode): ReactNode[] {
  const out: ReactNode[] = [];
  const nodes = (children ?? []).filter((n) => !(n.type === "text" && /^\n+$/.test(n.value ?? "")));
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (ctx.components && isEl(node, "p")) {
      const kids = node.children ?? [];
      const text = kids.length === 1 && kids[0].type === "text" ? (kids[0].value ?? "").trim() : "";
      const name = Object.keys(COMPONENT_TOKENS).find((k) => COMPONENT_TOKENS[k] === text);
      if (name && ctx.components[name] !== undefined) {
        out.push(createElement(Fragment, { key: next(ctx) }, ctx.components[name]));
        continue;
      }
    }
    if (ctx.layout.howto && isEl(node, "h2") && isEl(nodes[i + 1], "h3")) {
      // FAQ section: h3 + paragraph -> <section>, all inside a <div>
      out.push(toReact(node, ctx, parent));
      const sections: ReactNode[] = [];
      let j = i + 1;
      while (isEl(nodes[j], "h3") && isEl(nodes[j + 1], "p") && !isButtonPara(nodes[j + 1])) {
        const h3 = nodes[j];
        const p = nodes[j + 1];
        sections.push(
          createElement(
            "section",
            { key: next(ctx) },
            createElement("h3", { key: 0, className: FAQ_H3 }, ...mapChildren(h3.children, ctx, h3)),
            createElement("p", { key: 1, className: FAQ_P }, ...mapChildren(p.children, ctx, p)),
          ),
        );
        j += 2;
      }
      out.push(createElement("div", { key: next(ctx), className: "mt-4 space-y-5" }, ...sections));
      i = j - 1;
      continue;
    }
    if (ctx.layout.howto && !parent?.tagName && isButtonPara(node)) {
      // final paragraphs with only an internal link -> buttons
      const links: HastNode[] = [];
      let j = i;
      while (isButtonPara(nodes[j])) links.push(nodes[j++]);
      if (j === nodes.length) {
        out.push(
          createElement(
            "div",
            { key: next(ctx), className: "mt-10 flex flex-wrap gap-3" },
            ...links.map((p, idx) =>
              createElement(
                Link,
                { key: idx, href: String(p.children![0].properties!.href), className: `button ${idx === 0 ? "button-primary" : "button-secondary"}` },
                ...mapChildren(p.children![0].children, ctx, p.children![0]),
              ),
            ),
          ),
        );
        break;
      }
    }
    out.push(toReact(node, ctx, parent));
  }
  return out;
}

const TOKEN_RE = new RegExp(`(${Object.values(COMPONENT_TOKENS).join("|")})`);

function toReact(node: HastNode, ctx: Ctx, parent?: HastNode): ReactNode {
  if (node.type === "text") {
    const value = node.value ?? "";
    if (!TOKEN_RE.test(value)) return value;
    return createElement(
      Fragment,
      { key: next(ctx) },
      ...value.split(TOKEN_RE).map((part, idx) => {
        if (part === COMPONENT_TOKENS.cookie_settings_button) {
          return createElement(CookieSettingsButton, { key: idx, className: COOKIE_BUTTON_CLASS });
        }
        return part;
      }),
    );
  }
  if (node.type !== "element" || !node.tagName) return null;
  const tag = node.tagName;
  const props: Record<string, unknown> & { key: number } = { key: next(ctx) };
  const classes = node.properties?.className;
  if (Array.isArray(classes) && classes.length) props.className = classes.join(" ");
  if (ctx.layout.howto) {
    if (tag === "ol") props.className = OL_CLASS;
    if (tag === "strong" && parent?.tagName === "li") props.className = "text-foreground";
  }
  const kids = mapChildren(node.children, ctx, node);
  if (tag === "a") {
    const href = String(node.properties?.href ?? "");
    props.href = href;
    if (/^\/(?!\/)/.test(href)) return createElement(Link, { key: props.key, href }, ...kids);
    if (/^https?:\/\//i.test(href) && ctx.layout.externalBlank) {
      props.target = "_blank";
      props.rel = "noopener noreferrer";
    }
    return createElement("a", props, ...kids);
  }
  if (tag === "table") {
    return createElement("div", { key: props.key, className: "table-wrap" }, createElement("table", { key: 0 }, ...kids));
  }
  if (tag === "ol" && typeof node.properties?.start === "number" && node.properties.start !== 1) props.start = node.properties.start;
  if (tag === "img" || tag === "script" || tag === "iframe") throw new Error(`tag not allowed: <${tag}>`);
  return createElement(tag, props, ...kids);
}

// ---------------------------------------------------------------------------
// API

const nf = new Intl.NumberFormat(LOCALE);

/** Daily counts for {{jobs_count}} etc. (the same calculations the about page in the code used to do). */
async function siteCounts() {
  const jobs = await getJobs();
  const sources = new Set(jobs.map((job) => job.source).filter(Boolean)).size;
  const known = new Set<string>(districts);
  const regions = new Set(jobs.map((job) => job.district).filter((d): d is string => !!d && known.has(d))).size;
  return { jobs: nf.format(jobs.length), sources: nf.format(sources), regions: nf.format(regions) };
}

function buildArticle(
  slug: string,
  raw: string,
  counts: { jobs: string; sources: string; regions: string },
  jsonLd?: object,
  components?: Record<string, ReactNode>,
) {
  const { fm, body } = parsePageMd(`${slug}.md`, raw);
  const layout = LAYOUT[slug];
  if (!layout) throw new Error(`page without layout: ${slug}`);
  const md = expandTemplate(body, siteVars(counts), getPortals());
  const root = toHast(md);
  const nodes = (root.children ?? []).filter((n) => !(n.type === "text" && /^\n+$/.test(n.value ?? "")));
  if (!nodes.some((n) => isEl(n, "h1"))) nodes.unshift({ type: "element", tagName: "h1", children: [{ type: "text", value: fm.title }] });
  const ctx: Ctx = { layout, key: 0, components };
  const children = mapChildren(nodes, ctx);
  const head: ReactNode[] = [];
  if (jsonLd) {
    head.push(
      createElement("script", {
        key: "jsonld",
        type: "application/ld+json",
        dangerouslySetInnerHTML: { __html: JSON.stringify(jsonLd) },
      }),
    );
  }
  if (fm.kicker) head.push(createElement("p", { key: "kicker", className: "section-kicker" }, fm.kicker));
  return { fm, node: createElement("article", { className: layout.article }, ...head, ...children) };
}

const okCache = new Map<string, string | null>();

/** Validation error for the md (parse, placeholders, components) or null if it is fine. Used by /api/pages/validate. */
export function validatePageMd(file: string, md: string): string | null {
  try {
    buildArticle(file.replace(/\.md$/, ""), md, { jobs: "0", sources: "0", regions: "0" });
    return null;
  } catch (error) {
    return (error as Error).message;
  }
}

/** Validated CMS md (memoised), or null: the route uses the JSX in the code and a log line is written. */
function validCmsPage(slug: string): string | null {
  const raw = cmsPageRaw(slug);
  if (!raw) return null;
  const key = `${slug}\u0000${raw.md}`;
  let err = okCache.get(key);
  if (err === undefined) {
    err = validatePageMd(`${slug}.md`, raw.md);
    if (okCache.size > 40) okCache.clear();
    okCache.set(key, err);
  }
  if (err) {
    logPages(`page "${slug}" rejected, using the one in the code (${err})`);
    return null;
  }
  return raw.md;
}

/** <article> of the page from the CMS, or null (off, no copy or invalid page). */
export async function renderCmsPage(
  slug: string,
  opts: { jsonLd?: object; components?: Record<string, ReactNode> } = {},
): Promise<ReactNode | null> {
  const md = validCmsPage(slug);
  if (!md) return null;
  const counts = /\{\{\s*(jobs|sources|regions)_count\s*\}\}/.test(md)
    ? await siteCounts()
    : { jobs: "0", sources: "0", regions: "0" };
  try {
    return buildArticle(slug, md, counts, opts.jsonLd, opts.components).node;
  } catch (error) {
    logPages(`page "${slug}" failed to render, using the one in the code (${(error as Error).message})`);
    return null;
  }
}

/** metadata: from the CMS front matter when the page is valid; otherwise `fallback` (the metadata in the code). */
export function cmsPageMetadata(slug: string, fallback: Metadata): Metadata {
  const md = validCmsPage(slug);
  if (!md) return fallback;
  let fm: PageFrontmatter;
  try {
    fm = parsePageMd(`${slug}.md`, md).fm;
  } catch {
    return fallback;
  }
  const layout = LAYOUT[slug];
  return {
    title: fm.metaTitle, // o layout acrescenta ` | ${SITE_NAME}`
    description: fm.metaDescription,
    alternates: { canonical: fm.canonical },
    openGraph: { title: fm.ogTitle || `${fm.metaTitle} | ${SITE_NAME}`, description: fm.metaDescription, url: fm.route, type: "website" },
    ...(fm.noindex
      ? { robots: { index: false, follow: false } }
      : layout?.robotsExplicit
        ? { robots: { index: true, follow: true } }
        : {}),
  };
}
