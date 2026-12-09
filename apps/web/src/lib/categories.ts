import type { Job } from "@/lib/jobs";
import {
  districts as categoryDistricts,
  professions as taxonomyProfessions,
} from "@/lib/taxonomies";
import { companyDisplay, knownValue } from "@/lib/job-display";
import { emLocal } from "@/lib/pt-locative";
import { absoluteUrl, SITE_NAME, truncateMeta } from "@/lib/seo";
import type { Metadata } from "next";

export const CATEGORY_MIN_JOBS = 3;

const PROFESSION_LABELS = [...taxonomyProfessions, "Outros"] as const;

/** Distritos/regiões válidos para landings (continente + ilhas). */
export const CATEGORY_DISTRICTS = categoryDistricts;

function normalizeKey(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function toCategorySlug(label: string) {
  return normalizeKey(label);
}

const PROFESSION_BY_SLUG = new Map(
  PROFESSION_LABELS.map((label) => [toCategorySlug(label), label] as const),
);
const DISTRICT_BY_SLUG = new Map(
  CATEGORY_DISTRICTS.map((label) => [toCategorySlug(label), label] as const),
);

export function professionFromSlug(slug: string) {
  return PROFESSION_BY_SLUG.get(slug) ?? null;
}

export function districtFromSlug(slug: string) {
  return DISTRICT_BY_SLUG.get(slug) ?? null;
}

export function isKnownProfession(label: string) {
  return PROFESSION_BY_SLUG.has(toCategorySlug(label));
}

export function isKnownDistrict(label: string) {
  return DISTRICT_BY_SLUG.has(toCategorySlug(label));
}

export function isReservedCategorySlug(slug: string) {
  return PROFESSION_BY_SLUG.has(slug) || DISTRICT_BY_SLUG.has(slug);
}

export type CategoryKind = "profession" | "district" | "combo";

export type CategoryRef = {
  kind: CategoryKind;
  profession: string | null;
  district: string | null;
  path: string;
  title: string;
};

/** Vagas por página nas landings (o HTML com milhares de cards passava os 15 MB do Googlebot). */
export const CATEGORY_PAGE_SIZE = 50;

export function categoryTotalPages(count: number) {
  return Math.max(1, Math.ceil(count / CATEGORY_PAGE_SIZE));
}

/** Página 1 = URL base; seguintes em /pagina-N (self-canonical). */
export function categoryPagePath(path: string, page: number) {
  return page > 1 ? `${path}/pagina-${page}` : path;
}

/** "pagina-2" → 2. Página 1 não tem segmento próprio (devolve null). */
export function parseCategoryPageSegment(segment: string | undefined) {
  const match = segment?.match(/^pagina-(\d{1,4})$/);
  if (!match) return null;
  const page = Number(match[1]);
  return page >= 2 ? page : null;
}

/** "pagina-1" → redireciona para a URL base da landing. */
export function isFirstPageSegment(segment: string | undefined) {
  return Boolean(segment && /^pagina-0*1$/.test(segment));
}

export function sliceCategoryPage<T>(jobs: T[], page: number) {
  const start = (page - 1) * CATEGORY_PAGE_SIZE;
  return jobs.slice(start, start + CATEGORY_PAGE_SIZE);
}

export function categoryPath(
  profession: string | null | undefined,
  district: string | null | undefined,
) {
  const p = profession ? toCategorySlug(profession) : null;
  // "Portugal" = vaga nacional/remota, não é um distrito: não há /vagas/portugal nem
  // /vagas/<profissão>/portugal (dariam 404) — liga à profissão no país todo ou a /vagas.
  const rawD = district ? toCategorySlug(district) : null;
  const d = rawD === "portugal" ? null : rawD;
  if (p && d) return `/vagas/${p}/${d}`;
  if (p) return `/vagas/${p}`;
  if (d) return `/vagas/${d}`;
  return "/vagas";
}

/** Título H1 / SEO da landing (profissão, distrito ou combo). */
export function categoryHeading(
  kind: CategoryKind,
  profession: string | null,
  district: string | null,
) {
  if (kind === "combo" && profession && district) {
    return `Vagas de ${profession} ${emLocal(district)}`;
  }
  if (kind === "profession" && profession) {
    return `Vagas de ${profession} em Portugal`;
  }
  if (district) {
    return `Emprego na saúde ${emLocal(district)}`;
  }
  return "Vagas de saúde";
}

export function resolveCategoryFromSegments(
  a: string,
  b?: string,
): CategoryRef | null {
  if (b) {
    const profession = professionFromSlug(a);
    const district = districtFromSlug(b);
    if (!profession || !district) return null;
    return {
      kind: "combo",
      profession,
      district,
      path: categoryPath(profession, district),
      title: categoryHeading("combo", profession, district),
    };
  }

  const profession = professionFromSlug(a);
  if (profession) {
    return {
      kind: "profession",
      profession,
      district: null,
      path: categoryPath(profession, null),
      title: categoryHeading("profession", profession, null),
    };
  }

  const district = districtFromSlug(a);
  if (district) {
    return {
      kind: "district",
      profession: null,
      district,
      path: categoryPath(null, district),
      title: categoryHeading("district", null, district),
    };
  }

  return null;
}

export function filterJobsForCategory(
  jobs: Job[],
  profession: string | null,
  district: string | null,
) {
  return jobs.filter((job) => {
    if (profession && job.profession !== profession) return false;
    if (district && job.district !== district) return false;
    return true;
  });
}

export type CategoryStats = {
  jobs: Job[];
  count: number;
  topCompanies: Array<{ name: string; count: number }>;
  sectorCounts: Array<{ name: string; count: number }>;
  contractCounts: Array<{ name: string; count: number }>;
  districtCounts: Array<{ name: string; count: number }>;
  professionCounts: Array<{ name: string; count: number }>;
};

function topCounts(
  values: string[],
  limit = 5,
): Array<{ name: string; count: number }> {
  const map = new Map<string, number>();
  for (const value of values) {
    const key = value.trim() || "Outros";
    map.set(key, (map.get(key) || 0) + 1);
  }
  return [...map.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort(
      (a, b) =>
        b.count - a.count || a.name.localeCompare(b.name, "pt"),
    )
    .slice(0, limit);
}

export function buildCategoryStats(jobs: Job[]): CategoryStats {
  return {
    jobs,
    count: jobs.length,
    // Sem «Entidade anunciante (via IEFP)» e afins: não são o empregador real.
    topCompanies: topCounts(
      jobs.filter((job) => !companyDisplay(job.company).generic).map((job) => job.company),
      5,
    ),
    sectorCounts: topCounts(
      jobs.map((job) => job.sector),
      3,
    ),
    // Sem «a definir», «a combinar»…: não são tipos de contrato.
    contractCounts: topCounts(
      jobs.map((job) => knownValue(job.contract)).filter((value): value is string => Boolean(value)),
      4,
    ),
    districtCounts: topCounts(
      jobs.map((job) => job.district),
      8,
    ),
    professionCounts: topCounts(
      jobs.map((job) => job.profession),
      8,
    ),
  };
}

export function listEligibleCategories(jobs: Job[]): CategoryRef[] {
  const refs: CategoryRef[] = [];

  const professions = new Set(
    jobs.map((job) => job.profession).filter(isKnownProfession),
  );
  for (const profession of professions) {
    const subset = filterJobsForCategory(jobs, profession, null);
    if (subset.length < CATEGORY_MIN_JOBS) continue;
    refs.push({
      kind: "profession",
      profession,
      district: null,
      path: categoryPath(profession, null),
      title: categoryHeading("profession", profession, null),
    });
  }

  const districts = new Set(
    jobs.map((job) => job.district).filter(isKnownDistrict),
  );
  for (const district of districts) {
    const subset = filterJobsForCategory(jobs, null, district);
    if (subset.length < CATEGORY_MIN_JOBS) continue;
    refs.push({
      kind: "district",
      profession: null,
      district,
      path: categoryPath(null, district),
      title: categoryHeading("district", null, district),
    });
  }

  for (const profession of professions) {
    for (const district of districts) {
      const subset = filterJobsForCategory(jobs, profession, district);
      if (subset.length < CATEGORY_MIN_JOBS) continue;
      refs.push({
        kind: "combo",
        profession,
        district,
        path: categoryPath(profession, district),
        title: categoryHeading("combo", profession, district),
      });
    }
  }

  return refs
    .filter((ref) => {
      // Garantir que o path resolve na rota (evita chips 404).
      const segments = ref.path.replace(/^\/vagas\//, "").split("/");
      return Boolean(resolveCategoryFromSegments(segments[0], segments[1]));
    })
    .sort((a, b) => a.path.localeCompare(b.path, "pt"));
}

/** Chips para homepage/listagem: só categorias com página real, por volume. */
export function listCategoryChips(jobs: Job[], limit = 10): CategoryRef[] {
  return listEligibleCategories(jobs)
    .filter((item) => item.kind === "profession" || item.kind === "district")
    .map((item) => ({
      item,
      count: filterJobsForCategory(jobs, item.profession, item.district).length,
    }))
    .sort(
      (a, b) =>
        b.count - a.count || a.item.path.localeCompare(b.item.path, "pt"),
    )
    .slice(0, limit)
    .map(({ item }) => item);
}

export function isCategoryEligible(
  jobs: Job[],
  profession: string | null,
  district: string | null,
) {
  return (
    filterJobsForCategory(jobs, profession, district).length >=
    CATEGORY_MIN_JOBS
  );
}

/** «Público» → «público», «IPSS» → «IPSS»: minúsculas, mas as siglas ficam em maiúsculas. */
export function sectorPhrase(name: string) {
  return name
    .split(/\s+/)
    .map((word) => (/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{2,}$/.test(word) ? word : word.toLowerCase()))
    .join(" ");
}

export function buildCategoryIntro(
  stats: CategoryStats,
  profession: string | null,
  district: string | null,
) {
  const where = district ? emLocal(district) : "em Portugal";
  const what = profession
    ? `vagas de ${profession.toLowerCase()}`
    : "vagas de saúde";
  const companies = stats.topCompanies
    .slice(0, 3)
    .map((item) => item.name)
    .join(", ");
  const sectors = stats.sectorCounts
    .map((item) => `${item.count} no setor ${sectorPhrase(item.name)}`)
    .join(", ");
  const contracts = stats.contractCounts
    .slice(0, 3)
    .map((item) => item.name.toLowerCase())
    .join(", ");

  const focus =
    profession && district
      ? `Esta página reúne oportunidades de ${profession.toLowerCase()} ${where}, atualizadas a partir de fontes públicas e privadas.`
      : profession
        ? `Aqui encontras ${what} em vários distritos, com filtros por localização e setor.`
        : `Aqui encontras ${what} ${where}, agregadas de hospitais, laboratórios e outras entidades.`;

  const employerLine = companies
    ? `Entre as entidades que estão a contratar neste momento destacam-se ${companies}.`
    : `As ofertas vêm de entidades de saúde em todo o país.`;

  const mixLine = sectors
    ? `Neste momento há ${stats.count} ${stats.count === 1 ? "oferta ativa" : "ofertas ativas"}: ${sectors}.`
    : `Neste momento há ${stats.count} ${stats.count === 1 ? "oferta ativa" : "ofertas ativas"}.`;

  const contractLine = contracts
    ? `Os tipos de contrato mais comuns são ${contracts}.`
    : "";

  const cta =
    "Podes candidatar-te diretamente no site da entidade ou criar um alerta para receber novas oportunidades por email.";

  const text = [focus, mixLine, employerLine, contractLine, cta]
    .filter(Boolean)
    .join(" ");

  if (text.length <= 150 * 6) return text;
  return truncateMeta(text, 900);
}

/** Como a profissão aparece em pesquisas "emprego …" (GSC). */
const PROFESSION_SEARCH_PHRASE: Record<string, string> = {
  Enfermagem: "Emprego em Enfermagem",
  Medicina: "Emprego em Medicina",
  "Medicina Dentária": "Emprego em Medicina Dentária",
  Fisioterapia: "Emprego em Fisioterapia",
  Auxiliares: "Emprego para Auxiliar de Saúde",
  "Técnico de Saúde": "Emprego para Técnico de Saúde",
  Farmácia: "Emprego em Farmácia",
  Psicologia: "Emprego em Psicologia",
  Nutrição: "Emprego para Nutricionista",
  Veterinária: "Emprego em Veterinária",
  "Assistência Social": "Emprego em Serviço Social",
  Formação: "Emprego em Formação na Saúde",
  "Comercial / Farma": "Emprego Comercial / Farma",
  "Gestão & suporte": "Emprego em Gestão na Saúde",
  Administrativo: "Emprego Administrativo na Saúde",
  Outros: "Emprego na Saúde",
};

function professionSearchPhrase(profession: string) {
  return PROFESSION_SEARCH_PHRASE[profession] ?? `Emprego em ${profession}`;
}

const FRESH_DAYS = 7;

function countRecent(jobs: Job[] | undefined) {
  if (!jobs) return 0;
  const cutoff = Date.now() - FRESH_DAYS * 24 * 60 * 60 * 1000;
  return jobs.filter((job) => {
    const t = Date.parse(job.publishedAt);
    return !Number.isNaN(t) && t >= cutoff;
  }).length;
}

export function buildCategoryMetadata(
  ref: CategoryRef,
  count: number,
  jobs?: Job[],
  page = 1,
): Metadata {
  const vagas = count === 1 ? "1 vaga" : `${count} vagas`;
  const baseTitle =
    ref.kind === "combo" && ref.profession && ref.district
      ? `${professionSearchPhrase(ref.profession).replace(/^Emprego em /, "Emprego ")} ${emLocal(ref.district)}: ${vagas}`
      : ref.kind === "profession" && ref.profession
        ? `${professionSearchPhrase(ref.profession)}: ${vagas} em Portugal`
        : `Emprego na Saúde ${emLocal(ref.district ?? "Portugal")}: ${vagas}`;
  const title = page > 1 ? `${baseTitle} — página ${page}` : baseTitle;
  const baseDescription = professionDistrictDescription(
    ref,
    count,
    countRecent(jobs),
  );
  const description = truncateMeta(
    page > 1 ? `Página ${page}. ${baseDescription}` : baseDescription,
    160,
  );
  const url = categoryPagePath(ref.path, page);

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: "website",
      siteName: SITE_NAME,
      locale: "pt_PT",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

function professionDistrictDescription(
  ref: CategoryRef,
  count: number,
  recent: number,
) {
  const n = count === 1 ? "1 vaga" : `${count} vagas`;
  const fresh =
    recent > 0
      ? ` ${recent} ${recent === 1 ? "nova" : "novas"} nos últimos 7 dias.`
      : "";
  if (ref.kind === "combo" && ref.district) {
    return `${n} de ${ref.profession} ${emLocal(ref.district)}, atualizadas hoje.${fresh} Hospitais, clínicas e IPSS — candidata-te no site da entidade.`;
  }
  if (ref.kind === "profession") {
    return `${n} de ${ref.profession} em Portugal, atualizadas hoje.${fresh} Público, privado e IPSS num só sítio — filtra por distrito.`;
  }
  return `${n} de saúde ${emLocal(ref.district ?? "Portugal")}, atualizadas hoje.${fresh} Enfermagem, medicina, técnicos e mais — cria alertas grátis.`;
}

/** `jobs` = vagas da página atual. */
export function buildItemListJsonLd(ref: CategoryRef, jobs: Job[], page = 1) {
  const offset = (page - 1) * CATEGORY_PAGE_SIZE;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: page > 1 ? `${ref.title} — página ${page}` : ref.title,
    url: absoluteUrl(categoryPagePath(ref.path, page)),
    numberOfItems: jobs.length,
    itemListElement: jobs.slice(0, CATEGORY_PAGE_SIZE).map((job, index) => ({
      "@type": "ListItem",
      position: offset + index + 1,
      url: absoluteUrl(`/vagas/${job.slug}`),
      name: job.title,
    })),
  };
}

export function relatedCategoryLinks(
  all: CategoryRef[],
  current: CategoryRef,
  limit = 6,
): CategoryRef[] {
  if (current.kind === "combo" && current.profession) {
    return all
      .filter(
        (item) =>
          item.kind === "combo" &&
          item.profession === current.profession &&
          item.path !== current.path,
      )
      .slice(0, limit);
  }
  if (current.kind === "profession") {
    return all
      .filter(
        (item) =>
          item.kind === "combo" && item.profession === current.profession,
      )
      .slice(0, limit);
  }
  if (current.kind === "district") {
    return all
      .filter(
        (item) => item.kind === "combo" && item.district === current.district,
      )
      .slice(0, limit);
  }
  return [];
}

export function siblingDistrictLinks(
  all: CategoryRef[],
  current: CategoryRef,
  limit = 6,
): CategoryRef[] {
  if (current.kind !== "combo" || !current.profession) return [];
  return all
    .filter(
      (item) =>
        item.kind === "combo" &&
        item.profession === current.profession &&
        item.path !== current.path,
    )
    .slice(0, limit);
}

/**
 * Destino de uma landing sem vagas suficientes: a landing-mãe elegível mais próxima
 * (profissão, depois região), senão a listagem geral. Nunca /vagas?… — está bloqueado no
 * robots.txt e o Google marcava estes URLs como "bloqueada pelo robots.txt" (2026-11-09).
 */
export function fallbackCategoryPath(
  jobs: Parameters<typeof isCategoryEligible>[0],
  profession: string | null | undefined,
  district: string | null | undefined,
) {
  if (profession && district) {
    if (isCategoryEligible(jobs, profession, null)) return categoryPath(profession, null);
    if (isCategoryEligible(jobs, null, district)) return categoryPath(null, district);
  }
  return "/vagas";
}
