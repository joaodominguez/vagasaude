import type { Job } from "@/lib/jobs";
import {
  districts as categoryDistricts,
  professions as taxonomyProfessions,
} from "@/lib/taxonomies";
import { absoluteUrl, SITE_NAME, truncateMeta } from "@/lib/seo";
import { BRAZIL_STATES } from "@/lib/brazil-states";
import type { Metadata } from "next";

export const CATEGORY_MIN_JOBS = 3;

/**
 * Indexação (plano N2, 01/12/2026): as landings (profissão, estado, profissão × estado, cidade) com 3–4 vagas
 * continuam acessíveis (200, ligações internas) mas passam a noindex,follow e saem do sitemap.
 * Abaixo de CATEGORY_MIN_JOBS mantém-se o comportamento de sempre (redirect). As landings
 * profissão × cidade exigem LOCAL_MIN_JOBS (8) vagas, logo são sempre indexáveis.
 */
export const CATEGORY_INDEX_MIN_JOBS = 5;

export function isCategoryIndexable(count: number) {
  return count >= CATEGORY_INDEX_MIN_JOBS;
}

/**
 * Sub-landings de uma profissão, identificadas pelo título da vaga (pesquisas com
 * volume próprio, ex.: "vagas técnico de enfermagem"). As vagas continuam também
 * na landing da profissão-mãe. `pattern` corre sobre o título sem acentos, em minúsculas.
 */
const SUB_PROFESSIONS = [
  {
    label: "Técnico de Enfermagem",
    parent: "Enfermagem",
    pattern: /\btec(nico|nica|\.)?(\s*\(a\))?\s*(de |em )?\s*enf/,
  },
  {
    label: "Auxiliar de Enfermagem",
    parent: "Enfermagem",
    pattern: /\baux(iliar|\.)?(\s*\(a\))?\s*(de |em )?\s*enf/,
  },
  {
    // «enfermeiro RJ»: título com enfermeiro/enfermeira (técnicos e auxiliares dizem «enfermagem»).
    label: "Enfermeiro",
    parent: "Enfermagem",
    pattern: /\benfermeir[oa]/,
  },
] as const;

const PROFESSION_LABELS: string[] = [
  ...taxonomyProfessions,
  "Outros",
  ...SUB_PROFESSIONS.map((sub) => sub.label),
];

/** Estados brasileiros válidos para landings. */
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

function subProfession(label: string | null) {
  return SUB_PROFESSIONS.find((sub) => sub.label === label) ?? null;
}

const normalizedTitles = new WeakMap<Job, string>();

function normalizedTitle(job: Job) {
  let title = normalizedTitles.get(job);
  if (title === undefined) {
    title = job.title
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    normalizedTitles.set(job, title);
  }
  return title;
}

/** "Técnico de Enfermagem" → "Enfermagem"; profissões normais → null. */
export function parentProfession(label: string | null) {
  return subProfession(label)?.parent ?? null;
}

/** Sub-landings de uma profissão-mãe (ex.: Enfermagem → técnico, auxiliar). */
export function subProfessionsOf(label: string | null) {
  return SUB_PROFESSIONS.filter((sub) => sub.parent === label).map(
    (sub) => sub.label,
  );
}

/** Sub-landing a que a vaga pertence (pelo título), se houver. */
export function jobSubProfession(job: Job) {
  return (
    SUB_PROFESSIONS.find(
      (sub) =>
        job.profession === sub.parent && sub.pattern.test(normalizedTitle(job)),
    )?.label ?? null
  );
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
  const d = district ? toCategorySlug(district) : null;
  if (p && d) return `/vagas/${p}/${d}`;
  if (p) return `/vagas/${p}`;
  if (d) return `/vagas/${d}`;
  return "/vagas";
}

/** Título H1 / SEO da landing (profissão, estado ou combo). */
export function categoryHeading(
  kind: CategoryKind,
  profession: string | null,
  district: string | null,
) {
  if (kind === "combo" && profession && district) {
    return `Vagas de ${profession} em ${district}`;
  }
  if (kind === "profession" && profession) {
    return `Vagas de ${profession} no Brasil`;
  }
  if (district) {
    return `Emprego na saúde em ${district}`;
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
  const sub = subProfession(profession);
  return jobs.filter((job) => {
    if (sub) {
      if (job.profession !== sub.parent) return false;
      if (!sub.pattern.test(normalizedTitle(job))) return false;
    } else if (profession && job.profession !== profession) return false;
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
    topCompanies: topCounts(
      jobs.map((job) => job.company),
      5,
    ),
    sectorCounts: topCounts(
      jobs.map((job) => job.sector),
      3,
    ),
    contractCounts: topCounts(
      jobs.map((job) => job.contract),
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

/**
 * Contagens por categoria (profissão, estado, profissão × estado, sub-landings) numa só passagem
 * pelas vagas, guardadas por lista. Antes cada chamada percorria todas as vagas: listEligibleCategories
 * fazia centenas de combinações × 11 mil vagas em cada pedido e /vagas demorava 1–3 s no BR (15/12/2026).
 * A lista de vagas é a mesma referência enquanto o jobs.json não muda (e renova-se no máximo de 60 em 60 s),
 * por isso o WeakMap chega. Os números são exatamente os de filterJobsForCategory(...).length.
 */
const categoryCountIndexes = new WeakMap<Job[], Map<string, number>>();

function categoryCountKey(profession: string, district: string) {
  return `${profession}\u0000${district}`;
}

function categoryCountIndex(jobs: Job[]) {
  let index = categoryCountIndexes.get(jobs);
  if (index) return index;
  index = new Map();
  const add = (profession: string, district: string) => {
    const key = categoryCountKey(profession, district);
    index!.set(key, (index!.get(key) ?? 0) + 1);
  };
  for (const job of jobs) {
    const labels: string[] = [];
    // Uma profissão com o nome de uma sub-landing conta pelo título (como em filterJobsForCategory).
    if (job.profession && !subProfession(job.profession)) labels.push(job.profession);
    for (const sub of SUB_PROFESSIONS) {
      if (job.profession === sub.parent && sub.pattern.test(normalizedTitle(job))) labels.push(sub.label);
    }
    for (const label of labels) {
      add(label, "");
      if (job.district) add(label, job.district);
    }
    if (job.district) add("", job.district);
  }
  categoryCountIndexes.set(jobs, index);
  return index;
}

/** Igual a filterJobsForCategory(jobs, profession, district).length, sem percorrer as vagas. */
export function countJobsForCategory(
  jobs: Job[],
  profession: string | null,
  district: string | null,
) {
  if (!profession && !district) return jobs.length;
  return categoryCountIndex(jobs).get(categoryCountKey(profession || "", district || "")) ?? 0;
}

const eligibleCategoriesByJobs = new WeakMap<Job[], CategoryRef[]>();

export function listEligibleCategories(jobs: Job[]): CategoryRef[] {
  let refs = eligibleCategoriesByJobs.get(jobs);
  if (!refs) {
    refs = buildEligibleCategories(jobs);
    eligibleCategoriesByJobs.set(jobs, refs);
  }
  // Cópia: quem chama pode ordenar ou filtrar sem estragar a lista guardada.
  return refs.slice();
}

function buildEligibleCategories(jobs: Job[]): CategoryRef[] {
  const refs: CategoryRef[] = [];

  const professions = new Set(
    jobs.map((job) => job.profession).filter(isKnownProfession),
  );
  for (const sub of SUB_PROFESSIONS) {
    if (professions.has(sub.parent)) professions.add(sub.label);
  }
  for (const profession of professions) {
    if (countJobsForCategory(jobs, profession, null) < CATEGORY_MIN_JOBS) continue;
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
    if (countJobsForCategory(jobs, null, district) < CATEGORY_MIN_JOBS) continue;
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
      if (countJobsForCategory(jobs, profession, district) < CATEGORY_MIN_JOBS) continue;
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
      count: countJobsForCategory(jobs, item.profession, item.district),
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
  return countJobsForCategory(jobs, profession, district) >= CATEGORY_MIN_JOBS;
}

export function buildCategoryIntro(
  stats: CategoryStats,
  profession: string | null,
  district: string | null,
) {
  const where = district ? `em ${district}` : "no Brasil";
  const what = profession
    ? `vagas de ${profession.toLowerCase()}`
    : "vagas de saúde";
  const companies = stats.topCompanies
    .slice(0, 3)
    .map((item) => item.name)
    .join(", ");
  const sectors = stats.sectorCounts
    .map((item) => `${item.count} no setor ${item.name.toLowerCase()}`)
    .join(", ");
  const contracts = stats.contractCounts
    .filter((item) => item.name !== "A definir")
    .slice(0, 3)
    .map((item) => item.name.toLowerCase())
    .join(", ");

  const focus =
    profession && district
      ? `Esta página reúne oportunidades de ${profession.toLowerCase()} ${where}, atualizadas a partir de fontes públicas e privadas.`
      : profession
        ? `Aqui você encontra ${what} em vários estados, com filtros por localização e setor.`
        : `Aqui você encontra ${what} ${where}, agregadas de hospitais, laboratórios e outras entidades.`;

  const employerLine = companies
    ? `Entre as entidades que estão contratando neste momento destacam-se ${companies}.`
    : `As ofertas vêm de entidades de saúde em todo o país.`;

  const mixLine = sectors
    ? `Neste momento há ${stats.count} ${stats.count === 1 ? "oferta" : "ofertas"} ativas: ${sectors}.`
    : `Neste momento há ${stats.count} ${stats.count === 1 ? "oferta ativa" : "ofertas ativas"}.`;

  const contractLine = contracts
    ? `Os tipos de contrato mais comuns são ${contracts}.`
    : "";

  const cta =
    "Você pode se candidatar diretamente no site da entidade ou criar um alerta para receber novas oportunidades por email.";

  const text = [focus, mixLine, employerLine, contractLine, cta]
    .filter(Boolean)
    .join(" ");

  if (text.length <= 150 * 6) return text;
  return truncateMeta(text, 900);
}

export function buildCategoryMetadata(
  ref: CategoryRef,
  count: number,
  page = 1,
): Metadata {
  const offerWord = count === 1 ? "oferta ativa" : "ofertas ativas";
  const baseTitle =
    ref.kind === "combo"
      ? `Vagas de ${ref.profession} em ${ref.district}${comboUf(ref.district)}: ${count} ${count === 1 ? "vaga" : "vagas"}`
      : ref.kind === "profession"
        ? `${ref.profession}: ${count} vagas de saúde no Brasil`
        : `Saúde em ${ref.district}: ${count} ${offerWord}`;
  const title = page > 1 ? `${baseTitle} — página ${page}` : baseTitle;
  const description = truncateMeta(
    page > 1
      ? `Página ${page}. ${professionDistrictDescription(ref, count)}`
      : professionDistrictDescription(ref, count),
    160,
  );
  const url = categoryPagePath(ref.path, page);

  return {
    title,
    description,
    alternates: { canonical: url },
    ...(isCategoryIndexable(count) ? {} : { robots: { index: false, follow: true } }),
    openGraph: {
      title,
      description,
      url,
      type: "website",
      siteName: SITE_NAME,
      locale: "pt_BR",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

/** « (SP)» para o título das landings profissão × estado (pesquisas por sigla: «enfermeiro RJ»). */
function comboUf(district: string | null) {
  const uf = BRAZIL_STATES.find((state) => state.name === district)?.uf;
  return uf ? ` (${uf})` : "";
}

function professionDistrictDescription(ref: CategoryRef, count: number) {
  const n = count === 1 ? "1 vaga" : `${count} vagas`;
  if (ref.kind === "combo") {
    return `${n} de ${ref.profession} em ${ref.district}. Ofertas atualizadas de hospitais, clínicas e filantrópico — candidate-se no site da entidade.`;
  }
  if (ref.kind === "profession") {
    return `${n} de ${ref.profession} no Brasil. Público, privado e filantrópico agregados no VagaSaúde — filtre por estado e candidate-se.`;
  }
  return `${n} de saúde em ${ref.district}. Enfermagem, medicina, técnicos e outras profissões — pesquise e crie alertas no VagaSaúde.`;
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
