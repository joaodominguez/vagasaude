import type { Metadata } from "next";
import type { Job } from "@/lib/jobs";
import { enLugar } from "@/lib/es-locative";
import { employerLogo } from "@/lib/sources";
import { mapEmploymentType } from "@/lib/employment-type";
import { jsonLdSalary } from "@/lib/jsonld-salary";
import type { Legal } from "@/lib/legal-data";
import { isSneJob, sneOfferSentence, sneRoleTitle } from "@/lib/sne";
import { jobTitleTag } from "@/lib/job-title-tag";
import { isEvergreen } from "@/lib/job-display";

export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://vacantessalud.es";

/** Nombre propuesto (pendiente de confirmar por el propietario). */
export const SITE_NAME = "VacantesSalud";

/** Grafia alternativa da marca (como as pessoas a pesquisam), para o nome do site no Google. */
export const SITE_ALTERNATE_NAME = "Vacantes Salud";
export const DEFAULT_DESCRIPTION =
  "Ofertas de empleo sanitario en España: enfermería, medicina, TCAE, fisioterapia y más. Público, privado y concertado en un solo sitio: busca e inscríbete.";

export const HOME_TITLE = `${SITE_NAME} — Empleo sanitario en España`;

export const HOME_DESCRIPTION = DEFAULT_DESCRIPTION;

/**
 * C6 (03/12): hreflang recíproco só na home dos 4 sites de saúde (mesma marca, um por país). As outras páginas não
 * têm equivalentes diretos nos outros mercados, por isso ficam sem hreflang.
 */
export const HOME_HREFLANG = {
  "pt-PT": "https://vagasaude.pt/",
  "pt-BR": "https://vagasaude.com.br/",
  "es-ES": "https://vacantessalud.es/",
  "it-IT": "https://offertesanita.it/",
} as const;

export function buildHomeMetadata(jobCount?: number): Metadata {
  const countLine =
    typeof jobCount === "number" && jobCount > 0
      ? ` Más de ${jobCount} ofertas activas.`
      : "";
  const description = truncateMeta(`${HOME_DESCRIPTION}${countLine}`, 160);
  const title = HOME_TITLE;

  return {
    title: { absolute: title },
    description,
    alternates: { canonical: "/", languages: HOME_HREFLANG },
    openGraph: {
      title,
      description,
      url: "/",
      type: "website",
      siteName: SITE_NAME,
      locale: "es_ES",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export function absoluteUrl(path = "/") {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_URL}${normalized}`;
}

export function truncateMeta(text: string, max = 155) {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= max) return cleaned;
  return `${cleaned.slice(0, max - 1).trimEnd()}…`;
}

export function jobPath(slug: string) {
  return `/empleo/${slug}`;
}

export function jobUrl(slug: string) {
  return absoluteUrl(jobPath(slug));
}

export function jobMetaDescription(job: Job) {
  const snippet = truncateMeta(job.description, 110);
  return truncateMeta(
    `${job.title} ${enLugar(job.city)} · ${job.company}. ${snippet}`,
    160,
  );
}

/** Días de validez desde la última vez que la fuente devolvió la oferta. */
const VALID_THROUGH_DAYS_AFTER_SEEN = 30;

/**
 * validThrough: fecha de fin de la fuente si es futura; si no, última vez vista
 * por el scraper + 30 días. Una oferta que deja de aparecer en la fuente caduca
 * y sale del JobPosting, así que nunca queda con fechas pasadas.
 */
export function jobValidThrough(job: Job) {
  if (job.expiresAt) {
    const expires = new Date(job.expiresAt);
    if (!Number.isNaN(expires.getTime()) && expires.getTime() > Date.now()) {
      return expires.toISOString();
    }
  }
  const seen = new Date(job.lastSeenAt || Date.now());
  const base = Number.isNaN(seen.getTime()) || seen.getTime() > Date.now() ? new Date() : seen;
  const expires = new Date(base);
  expires.setUTCDate(expires.getUTCDate() + VALID_THROUGH_DAYS_AFTER_SEEN);
  return expires.toISOString();
}

/**
 * datePosted do JobPosting = dia em que vimos a oferta pela primeira vez no sitio (firstSeenAt =
 * createdAt), nunca en el futuro. Sin firstSeenAt válido cae a la fecha de publicación de la
 * fuente (también sin futuros). Antes era la más antigua de las dos: oferta de hace 2 meses
 * republicada hoy salía «vieja» para Google for Jobs (diagnóstico 15/12).
 */
export function safeDatePosted(publishedAt: string, firstSeen?: string | null) {
  const now = Date.now();
  const valid = (v?: string | null) => {
    const t = v ? Date.parse(v) : Number.NaN;
    return !Number.isNaN(t) && t <= now ? t : undefined;
  };
  const t = valid(firstSeen) ?? valid(publishedAt);
  return t === undefined ? undefined : new Date(t).toISOString();
}

export function buildJobMetadata(
  job: Job,
  options?: { expired?: boolean; canonicalSlug?: string },
): Metadata {
  const expired = Boolean(options?.expired);
  // D20 (08/12): título limpio «Puesto en Ciudad — Empresa», ≤ 60 caracteres (lib/job-title-tag.ts). Las del SNE
  // usan el puesto del SNE y no llevan «Empresa anunciante».
  const tag = jobTitleTag(job);
  const title = expired ? `${tag.title} (oferta cerrada)` : tag.title;
  const titleMeta: Metadata["title"] = !expired && tag.absolute ? { absolute: title } : title;
  const description = expired
    ? truncateMeta(
        `Esta oferta de ${job.profession} ${enLugar(job.city)} ya no está activa. Explora ofertas sanitarias parecidas en ${SITE_NAME}.`,
        160,
      )
    : jobMetaDescription(job);
  const url = jobPath(job.slug);
  // Republicación: canonical hacia la oferta principal (la copia sale del índice).
  const canonical = jobPath(options?.canonicalSlug || job.slug);

  return {
    title: titleMeta,
    description,
    alternates: { canonical },
    robots: expired
      ? { index: false, follow: true }
      : { index: true, follow: true },
    openGraph: {
      title,
      description,
      url,
      type: "article",
      siteName: SITE_NAME,
      locale: "es_ES",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

/** "1.499,15" / "1499.15" / "25.000" → número (formato es-ES). */
function parseEuroAmount(raw: string) {
  let value = raw.trim();
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(value)) {
    value = value.replace(/\./g, "").replace(",", ".");
  } else {
    value = value.replace(",", ".");
  }
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Retribución anunciada (ej.: "1.230 €/mes", "De 25.000€ a 35.000€ brutos/año").
 * No inventa valores: devuelve null si no hay importe en euros.
 */
export function parseAnnouncedSalary(salary: string | null | undefined): {
  currency: "EUR";
  unitText: "HOUR" | "DAY" | "MONTH" | "YEAR";
  value?: number;
  minValue?: number;
  maxValue?: number;
} | null {
  if (!salary?.trim()) return null;
  const text = salary.trim();
  const amounts = [
    ...text.matchAll(/(\d[\d.,]*)\s*(?:€|eur(?:os)?\b)|€\s*(\d[\d.,]*)/gi),
  ]
    .map((match) => parseEuroAmount(match[1] || match[2] || ""))
    .filter((n): n is number => n != null);
  if (amounts.length === 0) return null;
  const lower = text.toLowerCase();
  let unitText: "HOUR" | "DAY" | "MONTH" | "YEAR" = "MONTH";
  if (/\/\s*h\b|por hora|€\/hora|euros\/hora/.test(lower)) unitText = "HOUR";
  else if (/\/\s*d[ií]a|diari/.test(lower)) unitText = "DAY";
  else if (/\/\s*a[nñ]o|anual|al a[nñ]o|brutos?\/a[nñ]o/.test(lower) || Math.min(...amounts) >= 10000) unitText = "YEAR";
  if (amounts.length >= 2) {
    return {
      currency: "EUR",
      unitText,
      minValue: Math.min(...amounts),
      maxValue: Math.max(...amounts),
    };
  }
  return { currency: "EUR", unitText, value: amounts[0] };
}

/** baseSalary solo con período explícito e importe plausible (ver jsonld-salary.ts). */
function buildBaseSalaryJsonLd(job: Job) {
  const parsed = jsonLdSalary(job.salary);
  if (!parsed) return undefined;
  const value: Record<string, string | number> = { "@type": "QuantitativeValue", unitText: parsed.unitText };
  if (parsed.minValue != null) value.minValue = parsed.minValue;
  if (parsed.maxValue != null) value.maxValue = parsed.maxValue;
  if (parsed.value != null) value.value = parsed.value;
  return { "@type": "MonetaryAmount", currency: parsed.currency, value };
}

/** Logotipo y sitio del empleador solo cuando la fuente es el propio empleador (ver employerLogo). */
function hiringOrganizationExtras(job: Job): { logo?: string; sameAs?: string } {
  const employer = employerLogo(job);
  if (!employer) return {};
  try {
    return { logo: absoluteUrl(employer.logo), sameAs: new URL(employer.url).origin };
  } catch {
    return { logo: absoluteUrl(employer.logo) };
  }
}

export function buildJobPostingJsonLd(job: Job) {
  // Fecha en que la oferta entró en el sitio (primera vez vista); fallback: fecha de la fuente.
  const datePosted = safeDatePosted(job.publishedAt, job.firstSeenAt);
  const validThrough = jobValidThrough(job);
  const description = [job.description, ...job.requirements, ...job.responsibilities]
    .filter(Boolean)
    .join("\n\n");
  const baseSalary = buildBaseSalaryJsonLd(job);

  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    // C3: las ofertas del SNE llevan el puesto («Fisioterapeuta»), no la ocupación CNO con la ciudad.
    title: isSneJob(job) ? sneRoleTitle(job.title) : job.title,
    description,
    ...(datePosted ? { datePosted } : {}),
    ...(validThrough ? { validThrough } : {}),
    // Del contrato de la fuente (o título/inicio de la descripción); OTHER solo sin ninguna señal.
    employmentType:
      mapEmploymentType({
        contract: job.contract || (isSneJob(job) ? sneOfferSentence(job.description) : null),
        title: job.title,
        description: job.description,
      }) ?? "OTHER",
    occupationalCategory: job.profession,
    industry: "Healthcare",
    hiringOrganization: {
      "@type": "Organization",
      name: job.company,
      ...hiringOrganizationExtras(job),
    },
    jobLocation: {
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        addressLocality: job.city || job.district,
        addressRegion: job.district,
        addressCountry: "ES",
      },
    },
    ...(baseSalary ? { baseSalary } : {}),
    identifier: {
      "@type": "PropertyValue",
      name: job.company,
      value: job.sourceId || job.slug,
    },
    url: jobUrl(job.slug),
    directApply: false,
  };
}

export function buildWebsiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    alternateName: SITE_ALTERNATE_NAME,
    url: SITE_URL,
    description: DEFAULT_DESCRIPTION,
    inLanguage: "es-ES",
  };
}

/** `legal` viene de getLegal() (lib/legal-data.ts, solo servidor): seo.ts lo importan componentes cliente. */
export function buildOrganizationJsonLd(legal: Legal) {
  const PARENT_BRAND = legal.parentBrand;
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    alternateName: SITE_ALTERNATE_NAME,
    url: SITE_URL,
    logo: absoluteUrl("/icon.svg"),
    description: DEFAULT_DESCRIPTION,
    parentOrganization: {
      "@type": "Organization",
      name: PARENT_BRAND.name,
      url: PARENT_BRAND.url,
      legalName: PARENT_BRAND.legalName,
      taxID: PARENT_BRAND.taxId,
      address: { "@type": "PostalAddress", ...PARENT_BRAND.address },
    },
  };
}
