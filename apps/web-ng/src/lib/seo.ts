import type { Metadata } from "next";
import type { Legal } from "@/lib/legal-data";
import { SOCIAL } from "@/components/social-links";
import type { Job } from "@/lib/jobs";
import { mapEmploymentType } from "@/lib/employment-type";
import { JOB_SOURCES } from "@/lib/sources";
import { isLowValueSource } from "@/lib/index-policy";
import { isEvergreen } from "@/lib/job-display";

export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://medjobs.ng";

/** Brand name. */
export const SITE_NAME = "MedJobs Nigeria";

/** Alternative spelling of the brand (how people may search for it), used as the alternate site name for Google. */
export const SITE_ALTERNATE_NAME = "MedJobs.ng";

/** Sister site (schools and education jobs). */
export const SISTER_SITE = { name: "SchoolJobs Nigeria", url: "https://schooljobs.ng" } as const;

export const DEFAULT_DESCRIPTION =
  "Healthcare jobs in Nigeria: doctors, nurses, pharmacists, laboratory scientists, CHEWs and public health roles. Public, private and NGO jobs in one place, each linking to the employer's own application page.";

export const HOME_TITLE = `${SITE_NAME}: Healthcare Jobs in Nigeria`;

export const HOME_DESCRIPTION = DEFAULT_DESCRIPTION;

export function buildHomeMetadata(jobCount?: number): Metadata {
  const countLine =
    typeof jobCount === "number" && jobCount > 0
      ? ` ${jobCount} active jobs.`
      : "";
  const description = truncateMeta(`${HOME_DESCRIPTION}${countLine}`, 160);
  const title = HOME_TITLE;

  return {
    title: { absolute: title },
    description,
    alternates: { canonical: "/" },
    openGraph: {
      title,
      description,
      url: "/",
      type: "website",
      siteName: SITE_NAME,
      locale: "en_NG",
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
  return `/jobs/${slug}`;
}

export function jobUrl(slug: string) {
  return absoluteUrl(jobPath(slug));
}

export function jobMetaDescription(job: Job) {
  const snippet = truncateMeta(job.description, 110);
  return truncateMeta(
    `${job.title} in ${job.city} · ${job.company}. ${snippet}`,
    160,
  );
}

/**
 * validThrough: ONLY the employer's explicit closing date, when it is still in the future. With no stated
 * deadline the field is omitted: we never invent or estimate a deadline for structured data. A job that
 * disappears from its source is closed by the job store (MAX_UNSEEN_DAYS), and its page then drops the JobPosting.
 */
export function jobValidThrough(job: Job): string | null {
  if (job.expiresAt) {
    const expires = new Date(job.expiresAt);
    if (!Number.isNaN(expires.getTime()) && expires.getTime() > Date.now()) {
      return expires.toISOString();
    }
  }
  return null;
}

/**
 * datePosted of the JobPosting: the stable original date. publishedAt already comes from the job store as the
 * earliest of the source date and the first time seen; the min with firstSeenAt is belt and braces.
 * It never moves when the source "republishes" the advert and is never the request time.
 */
export function safeDatePosted(value: string, firstSeen?: string | null) {
  const times = [value, firstSeen]
    .map((v) => (v ? Date.parse(v) : Number.NaN))
    .filter((t) => !Number.isNaN(t) && t <= Date.now());
  if (!times.length) return undefined;
  return new Date(Math.min(...times)).toISOString();
}

export function buildJobMetadata(
  job: Job,
  options?: { expired?: boolean; canonicalSlug?: string },
): Metadata {
  const expired = Boolean(options?.expired);
  const title = expired
    ? `${job.title} (closed) | ${job.company}`
    : `${job.title} | ${job.company}`;
  const description = expired
    ? truncateMeta(
        `This ${job.profession.toLowerCase()} job in ${job.city} has closed. Browse similar healthcare jobs on ${SITE_NAME}.`,
        160,
      )
    : jobMetaDescription(job);
  const url = jobPath(job.slug);
  // Republished job: canonical points to the main job (the copy leaves the index).
  const canonical = jobPath(options?.canonicalSlug || job.slug);

  return {
    title,
    description,
    alternates: { canonical },
    // Agency/low-value sources (lib/index-policy.ts) and closed jobs stay out of the index, page remains browsable.
    robots: expired || isLowValueSource(job)
      ? { index: false, follow: true }
      : { index: true, follow: true },
    openGraph: {
      title,
      description,
      url,
      type: "article",
      siteName: SITE_NAME,
      locale: "en_NG",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

/** "150,000" / "1,250,000.50" -> number (en-NG format). */
function parseNairaAmount(raw: string) {
  const n = Number(raw.trim().replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Salary stated in the advert (e.g. "₦150,000 per month", "NGN 2,500,000 per annum").
 * Never invents values: returns null when there is no naira amount.
 */
export function parseAnnouncedSalary(salary: string | null | undefined): {
  currency: "NGN";
  unitText: "HOUR" | "DAY" | "MONTH" | "YEAR";
  value?: number;
  minValue?: number;
  maxValue?: number;
} | null {
  if (!salary?.trim()) return null;
  // "NGN 150,000-250,000 per month": the second figure of a range has no currency sign of its own.
  const text = salary
    .trim()
    .replace(
      /((?:₦|\bngn\b|\bnaira\b|\bN(?=\s?\d))\s*\d[\d,]*(?:\.\d+)?)\s*(?:-|–|—|\bto\b)\s*(\d[\d,]*(?:\.\d+)?)(?![\d,])/gi,
      (_m, a: string, b: string) => `${a} - ₦${b}`,
    );
  const amounts = [
    ...text.matchAll(/(?:₦|\bngn\b|\bnaira\b|\bN(?=\s?\d))\s*(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)\s*(?:naira|ngn)\b/gi),
  ]
    .map((match) => parseNairaAmount(match[1] || match[2] || ""))
    .filter((n): n is number => n != null);
  if (amounts.length === 0) return null;
  const lower = text.toLowerCase();
  let unitText: "HOUR" | "DAY" | "MONTH" | "YEAR" = "MONTH";
  if (/\/\s*h\b|per hour|an hour|hourly/.test(lower)) unitText = "HOUR";
  else if (/\/\s*day|per day|daily/.test(lower)) unitText = "DAY";
  else if (/per annum|annual|\/\s*year|per year|yearly|p\.a\./.test(lower)) unitText = "YEAR";
  if (amounts.length >= 2) {
    return { currency: "NGN", unitText, minValue: Math.min(...amounts), maxValue: Math.max(...amounts) };
  }
  return { currency: "NGN", unitText, value: amounts[0] };
}

/** Plausible ranges (NGN gross) per unit: outside them the figure is discarded, never corrected. */
const SALARY_RANGE = {
  HOUR: [100, 200_000],
  MONTH: [30_000, 30_000_000],
  YEAR: [360_000, 360_000_000],
} as const;

/** Unit stated explicitly in the text (not guessed from the amount). */
function explicitSalaryUnit(salary: string): "HOUR" | "MONTH" | "YEAR" | null {
  const t = salary.toLowerCase();
  const found = new Set<"HOUR" | "MONTH" | "YEAR">();
  if (/\/\s*h\b|per hour|an hour|hourly/.test(t)) found.add("HOUR");
  if (/per month|\/\s*month|monthly|a month/.test(t)) found.add("MONTH");
  if (/per annum|annual|\/\s*year|per year|yearly|p\.a\./.test(t)) found.add("YEAR");
  return found.size === 1 ? [...found][0] : null;
}

/**
 * Employer site (sameAs): only for sources that are the employer's own site with a single employer.
 * Aggregators (several employers) and third-party applicant tracking systems are excluded.
 * No logo in the JobPosting data: source logos only appear in the home strip (components/partners.tsx).
 */
const MULTI_EMPLOYER_SOURCES = new Set(["reliefweb"]);
const THIRD_PARTY_ATS = /myworkdayjobs\.com|icims\.com|reliefweb\.int/i;

function hiringOrganizationExtras(job: Job): { logo?: string; sameAs?: string } {
  const logo = {};
  const id = job.source?.toLowerCase();
  if (!id || MULTI_EMPLOYER_SOURCES.has(id)) return logo;
  const meta = JOB_SOURCES.find((s) => s.id === id);
  if (!meta || THIRD_PARTY_ATS.test(meta.url)) return logo;
  try {
    return { ...logo, sameAs: new URL(meta.url).origin };
  } catch {
    return logo;
  }
}

function buildBaseSalaryJsonLd(job: Job) {
  const parsed = parseAnnouncedSalary(job.salary);
  if (!parsed || !job.salary) return undefined;
  const unit = explicitSalaryUnit(job.salary);
  if (!unit) return undefined;
  const [lo, hi] = SALARY_RANGE[unit];
  const inRange = (n: number) => n >= lo && n <= hi;
  if (parsed.minValue != null && parsed.maxValue != null) {
    if (!inRange(parsed.minValue) || !inRange(parsed.maxValue)) return undefined;
  } else if (parsed.value == null || !inRange(parsed.value)) {
    return undefined;
  }
  parsed.unitText = unit;
  const value: Record<string, string | number> = {
    "@type": "QuantitativeValue",
    unitText: parsed.unitText,
  };
  if (parsed.minValue != null && parsed.maxValue != null) {
    value.minValue = parsed.minValue;
    value.maxValue = parsed.maxValue;
  } else if (parsed.value != null) {
    value.value = parsed.value;
  } else {
    return undefined;
  }
  return { "@type": "MonetaryAmount", currency: parsed.currency, value };
}

export function buildJobPostingJsonLd(job: Job) {
  // "Always open" adverts: use the date the job entered the site (not the old source date).
  const datePosted =
    isEvergreen(job) && job.firstSeenAt
      ? safeDatePosted(job.firstSeenAt)
      : safeDatePosted(job.publishedAt, job.firstSeenAt);
  const validThrough = jobValidThrough(job);
  // job.description already holds the full advert text; requirements and responsibilities are parsed out of
  // it for the page layout, so adding them again would only duplicate the text in the structured data.
  const description = job.description;
  const baseSalary = buildBaseSalaryJsonLd(job);

  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description,
    ...(datePosted ? { datePosted } : {}),
    ...(validThrough ? { validThrough } : {}),
    // From the contract/title/start of the description; OTHER only with no indication at all.
    employmentType: mapEmploymentType({ contract: job.contract, title: job.title, description: job.description }) ?? "OTHER",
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
        addressCountry: "NG",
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
    inLanguage: "en-NG",
  };
}

/** `legal` vem de getLegal() (lib/legal-data.ts, só servidor): o seo.ts é importado por componentes cliente. */
export function buildOrganizationJsonLd(legal: Legal) {
  const { owner: LEGAL_OWNER, parentBrand: PARENT_BRAND } = legal;
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: SITE_NAME,
    alternateName: SITE_ALTERNATE_NAME,
    url: SITE_URL,
    logo: absoluteUrl("/icon.svg"),
    description: DEFAULT_DESCRIPTION,
    email: LEGAL_OWNER.email,
    sameAs: SOCIAL.filter((s) => s.url).map((s) => s.url),
    // Parent brand (E-E-A-T): MedJobs Nigeria is a Quase portal, a brand of Truecode, Lda.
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
