import fs from "node:fs";
import path from "node:path";
import { cache } from "react";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeSanitize from "rehype-sanitize";
import rehypeExternalLinks from "rehype-external-links";
import rehypeStringify from "rehype-stringify";
import { parse as parseYaml } from "yaml";
import { isKnownDistrict, isKnownProfession } from "@/lib/categories";
import { cmsArticlesSync, refreshCmsArticles } from "@/lib/cms-articles";
import { formatDateLong } from "@/lib/format";

/** News and guides: Markdown files in content/news/<slug>.md (server only). The folder may be empty. */

export const NEWS_CATEGORIES = {
  guides: {
    label: "Guides",
    description:
      "Practical guides for healthcare professionals in Nigeria: CVs, applications, licensing and finding work.",
  },
  recruitment: {
    label: "Recruitment",
    description:
      "Summaries of recruitment exercises and public adverts for healthcare professionals in Nigeria.",
  },
  "salaries-and-careers": {
    label: "Salaries and careers",
    description:
      "News on pay scales, allowances, career progression and working conditions of healthcare professionals.",
  },
  "job-market": {
    label: "Job market",
    description:
      "Periodic reports and analysis of the healthcare job market in Nigeria, with data from the jobs on MedJobs Nigeria.",
  },
} as const;

export type NewsCategory = keyof typeof NEWS_CATEGORIES;

export const NEWS_PAGE_SIZE = 20;
/** /news/* segments that cannot be used as slugs. */
const RESERVED_SLUGS = new Set(["category", "page", "rss.xml"]);
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export type NewsSource = { label: string; url: string };

export type NewsArticle = {
  title: string;
  slug: string;
  date: string;
  updated?: string;
  author: string;
  category: NewsCategory;
  summary: string[];
  description: string;
  professions: string[];
  districts: string[];
  sources: NewsSource[];
  draft: boolean;
  /** Local path under /public (WebP 1600x900); thumbnail: <name>-sm.webp (640x360). */
  image?: string;
  imageAlt?: string;
  imageCredit?: string;
  imageCreditUrl?: string;
  /** Raw Markdown (without front matter). */
  body: string;
};

export function isNewsCategory(value: string): value is NewsCategory {
  return Object.prototype.hasOwnProperty.call(NEWS_CATEGORIES, value);
}

export function newsCategoryLabel(category: NewsCategory) {
  return NEWS_CATEGORIES[category].label;
}

/** Thumbnail (640x360) of the cover image, for cards. */
export const newsThumb = (image: string) =>
  image.replace(/\.webp$/, "-sm.webp");

/** JPEG 1200x630 (centred crop) only for og:image/twitter:image. */
export const newsOgImage = (image: string) =>
  image.replace(/\.webp$/, "-og.jpg");

export const newsPath = (slug: string) => `/news/${slug}`;
export const newsCategoryPath = (category: NewsCategory) =>
  `/news/category/${category}`;
export const newsPagePath = (page: number) =>
  page <= 1 ? "/news" : `/news/page/${page}`;

function contentDir() {
  return path.join(process.cwd(), "content", "news");
}

/** Drafts never exist in production (neither at build nor at runtime). */
function draftsAllowed() {
  return process.env.NODE_ENV !== "production";
}

function fail(file: string, message: string): never {
  throw new Error(`[news] ${file}: ${message}`);
}

function str(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function strList(file: string, field: string, value: unknown): string[] {
  if (value == null) return [];
  if (!Array.isArray(value)) fail(file, `"${field}" must be a list`);
  return value.map((item) => String(item).trim()).filter(Boolean);
}

function isoDate(file: string, field: string, value: unknown): string {
  // YAML may return a Date: normalise to YYYY-MM-DD.
  const text =
    value instanceof Date ? value.toISOString().slice(0, 10) : str(value);
  if (!DATE_RE.test(text) || Number.isNaN(Date.parse(text))) {
    fail(file, `"${field}" must be an ISO date (YYYY-MM-DD)`);
  }
  return text;
}

function parseArticle(filename: string, raw: string): NewsArticle {
  const match = raw.replace(/^﻿/, "").match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) fail(filename, "missing YAML front matter (---)");
  let data: Record<string, unknown>;
  try {
    data = (parseYaml(match[1], { schema: "core" }) ?? {}) as Record<string, unknown>;
  } catch (error) {
    return fail(filename, `invalid YAML (${(error as Error).message})`);
  }

  const expectedSlug = filename.replace(/\.md$/, "");
  const slug = str(data.slug);
  if (slug !== expectedSlug) fail(filename, `"slug" must match the file name (${expectedSlug})`);
  if (!SLUG_RE.test(slug) || RESERVED_SLUGS.has(slug)) fail(filename, `invalid or reserved slug: ${slug}`);

  const title = str(data.title);
  if (!title) fail(filename, 'missing "title"');
  const category = str(data.category);
  if (!isNewsCategory(category)) {
    fail(filename, `invalid "category": ${category || "(empty)"} (${Object.keys(NEWS_CATEGORIES).join(" | ")})`);
  }
  const summary = strList(filename, "summary", data.summary);
  if (summary.length === 0) fail(filename, '"summary" needs at least 1 point (ideally 3)');
  const description = str(data.description);
  if (!description) fail(filename, 'missing "description"');

  const professions = strList(filename, "professions", data.professions);
  for (const p of professions) if (!isKnownProfession(p)) fail(filename, `unknown profession: ${p}`);
  const districts = strList(filename, "districts", data.districts);
  for (const d of districts) if (!isKnownDistrict(d)) fail(filename, `unknown state: ${d}`);

  const sources: NewsSource[] = [];
  if (data.sources != null) {
    if (!Array.isArray(data.sources)) fail(filename, '"sources" must be a list');
    for (const item of data.sources as Array<Record<string, unknown>>) {
      const label = str(item?.label);
      const url = str(item?.url);
      if (!label || !/^https?:\/\//i.test(url)) fail(filename, '"sources" needs {label, url http(s)}');
      sources.push({ label, url });
    }
  }

  const image = str(data.image);
  if (
    image &&
    !/^\/news\/[a-z0-9-]+\.webp$/.test(image) &&
    !/^\/media\/news\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(webp|jpe?g|png|avif)$/.test(image)
  ) {
    fail(filename, '"image" must be /news/<name>.webp (in public/) or /media/news/<tenant>/<slug>.webp (CMS, with <slug>-sm.webp and <slug>-og.jpg)');
  }
  if (image && !str(data.imageAlt)) fail(filename, '"imageAlt" is missing (alternative text of the image)');
  return {
    title,
    slug,
    date: isoDate(filename, "date", data.date),
    updated: data.updated ? isoDate(filename, "updated", data.updated) : undefined,
    author: str(data.author) || "MedJobs Nigeria editorial team",
    category,
    summary,
    description,
    professions,
    districts,
    sources,
    draft: data.draft === true,
    image: image || undefined,
    imageAlt: str(data.imageAlt) || undefined,
    imageCredit: str(data.imageCredit) || undefined,
    imageCreditUrl: str(data.imageCreditUrl) || undefined,
    body: match[2],
  };
}

function buildFiles(): { file: string; raw: string }[] {
  const dir = contentDir();
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".md") && file !== "IMAGES.md") // IMAGES.md = licence register, not an article
    .map((file) => ({ file, raw: fs.readFileSync(path.join(dir, file), "utf8") }));
}

/** Immediate refresh from the CMS (forced, no ETag): called by /api/revalidate. Never throws. */
export function refreshArticlesFromCms() {
  return refreshCmsArticles(parseArticle, true);
}

/** All visible articles (drafts only outside production), newest first. */
export const listArticles = cache((): NewsArticle[] => {
  // CMS (only with CMS_ARTICLES=1): memory -> disk copy; if there is nothing, the build's .md files as usual
  const fromCms = cmsArticlesSync(parseArticle);
  const files = fromCms ? fromCms.map((a) => ({ file: `${a.slug}.md`, raw: a.md })) : buildFiles();
  const articles = files
    .map(({ file, raw }) => parseArticle(file, raw))
    .filter((article) => draftsAllowed() || !article.draft);
  return articles.sort(
    (a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, "en"),
  );
});

export function getArticle(slug: string): NewsArticle | null {
  return listArticles().find((article) => article.slug === slug) ?? null;
}

export function listArticlesByCategory(category: NewsCategory) {
  return listArticles().filter((article) => article.category === category);
}

/** Categories with at least 1 visible article, in the order of NEWS_CATEGORIES. */
export function listNewsCategories(): NewsCategory[] {
  const used = new Set(listArticles().map((article) => article.category));
  return (Object.keys(NEWS_CATEGORIES) as NewsCategory[]).filter((c) => used.has(c));
}

export function relatedArticles(article: NewsArticle, limit = 3) {
  return listArticles()
    .filter((other) => other.category === article.category && other.slug !== article.slug)
    .slice(0, limit);
}

/** Articles linked to a profession and/or a state (job landing pages). `districts` holds the states. */
export function articlesForCategory(
  profession: string | null,
  district: string | null,
  limit = 3,
) {
  return listArticles()
    .filter(
      (article) =>
        (profession != null && article.professions.includes(profession)) ||
        (district != null && article.districts.includes(district)),
    )
    .slice(0, limit);
}

export function newsTotalPages(count: number) {
  return Math.max(1, Math.ceil(count / NEWS_PAGE_SIZE));
}

export function formatNewsDate(date: string) {
  return formatDateLong(new Date(`${date}T12:00:00Z`));
}

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype) // no raw HTML: the Markdown does not pass HTML through
  .use(rehypeSanitize)
  .use(rehypeExternalLinks, {
    target: "_blank",
    rel: ["noopener"],
    // only absolute http(s) links; relative ones (/jobs...) stay internal
    test: (node) => /^https?:\/\//i.test(String(node.properties?.href ?? "")),
  })
  .use(rehypeStringify);

/** Markdown -> sanitised HTML (run on the server, at build/ISR). */
export async function renderArticleHtml(body: string) {
  return String(await processor.process(body));
}

/** true if at least one visible article exists (to show/hide the links to the news). */
export function hasArticles() {
  return listArticles().length > 0;
}

/**
 * Validation for the CMS (POST /api/news/validate): the same parseArticle used to read the articles.
 * Returns null if the .md is valid, otherwise the readable error message.
 */
export function validateArticleMd(file: string, md: string): string | null {
  try {
    parseArticle(file, md);
    return null;
  } catch (error) {
    return (error as Error).message.replace(/^\[notizie\] [^:]+: /, "");
  }
}
