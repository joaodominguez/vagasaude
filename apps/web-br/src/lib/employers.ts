/**
 * Páginas de empregador (/empresas/[slug]) — para profissionais de saúde.
 *
 * Agrupa as vagas ativas por empresa (nome já normalizado nos cards). Só gera página
 * para empregadores com EMPLOYER_MIN_JOBS vagas ou mais; anunciantes anónimos
 * ("confidencial", "via SINE"...) ficam de fora. Tudo é calculado a partir das vagas —
 * nada de avaliações, seguros ou dados de doentes.
 */
import type { Job } from "@/lib/jobs";
import { categoryPath, isCategoryEligible, toCategorySlug } from "@/lib/categories";
import { parseAnnouncedSalary } from "@/lib/seo";
import { validLastmodMs } from "@/lib/lastmod";

export const EMPLOYER_MIN_JOBS = 5;
export const EMPLOYER_JOBS_SHOWN = 30;

const ANONYMOUS_RE = /anunciante|confidencial|sigilos|n[aã]o divulgad|n[aã]o informad|via (sine|iefp|sne)|empresa parceira/i;

export type Employer = {
  slug: string;
  name: string;
  path: string;
  jobs: Job[];
};

export function employerPath(slug: string) {
  return `/empresas/${slug}`;
}

const cache = new WeakMap<Job[], Employer[]>();

/**
 * Histerese (20-11-2026): uma empresa com EMPLOYER_MIN_JOBS vagas nos últimos
 * EMPLOYER_HISTORY_DAYS dias (ativas + expiradas vistas nesse período) mantém a página
 * enquanto tiver pelo menos 1 vaga ativa. Antes, ao descer de 5 para 4 vagas a página
 * passava a redirecionar e o Google perdia páginas que já mostrava.
 * O histórico é registado por jobs-data para cada lista de vagas (mesma referência).
 */
export const EMPLOYER_HISTORY_DAYS = 30;

type HistoryJob = {
  company: string | null;
  status: string;
  lastSeenAt?: string | null;
  updatedAt?: string | null;
};

const historyByJobs = new WeakMap<Job[], Map<string, number>>();

export function hasEmployerHistory(jobs: Job[]) {
  return historyByJobs.has(jobs);
}

export function setEmployerHistory(jobs: Job[], history: Map<string, number>) {
  historyByJobs.set(jobs, history);
}

/** Vagas por empresa (slug): ativas + expiradas vistas nos últimos EMPLOYER_HISTORY_DAYS dias. */
export function countEmployerHistory(stored: HistoryJob[], now = Date.now()) {
  const cutoff = now - EMPLOYER_HISTORY_DAYS * 86_400_000;
  const counts = new Map<string, number>();
  for (const job of stored) {
    if (job.status === "expired") {
      const seen = Date.parse(job.lastSeenAt || job.updatedAt || "");
      if (Number.isNaN(seen) || seen < cutoff) continue;
    } else if (job.status !== "published") {
      continue;
    }
    const name = (job.company || "").trim();
    if (!name || ANONYMOUS_RE.test(name)) continue;
    const slug = toCategorySlug(name);
    if (!slug) continue;
    counts.set(slug, (counts.get(slug) ?? 0) + 1);
  }
  return counts;
}

/** Empregadores elegíveis, por nº de vagas (desc). */
export function listEmployers(jobs: Job[]): Employer[] {
  const cached = cache.get(jobs);
  if (cached) return cached;
  const history = historyByJobs.get(jobs);
  const groups = new Map<string, { names: Map<string, number>; jobs: Job[] }>();
  for (const job of jobs) {
    const name = (job.company || "").trim();
    if (!name || ANONYMOUS_RE.test(name)) continue;
    const slug = toCategorySlug(name);
    if (!slug) continue;
    const group: { names: Map<string, number>; jobs: Job[] } = groups.get(slug) ?? { names: new Map(), jobs: [] };
    group.names.set(name, (group.names.get(name) ?? 0) + 1);
    group.jobs.push(job);
    groups.set(slug, group);
  }
  const list: Employer[] = [];
  for (const [slug, group] of groups) {
    if (group.jobs.length < EMPLOYER_MIN_JOBS && (history?.get(slug) ?? 0) < EMPLOYER_MIN_JOBS) continue;
    const name = [...group.names.entries()].sort((a, b) => b[1] - a[1])[0][0];
    list.push({ slug, name, path: employerPath(slug), jobs: group.jobs });
  }
  list.sort((a, b) => b.jobs.length - a.jobs.length || a.name.localeCompare(b.name, "pt"));
  cache.set(jobs, list);
  return list;
}

export function findEmployer(jobs: Job[], slug: string) {
  return listEmployers(jobs).find((employer) => employer.slug === slug) ?? null;
}

/** Empresa com vagas, mas abaixo do mínimo (redirecionar para o índice, não 404). */
export function hasAnyJobs(jobs: Job[], slug: string) {
  return jobs.some((job) => job.company && toCategorySlug(job.company) === slug);
}

function topCounts(values: string[], limit: number) {
  const map = new Map<string, number>();
  for (const value of values) {
    if (!value) continue;
    map.set(value, (map.get(value) ?? 0) + 1);
  }
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt"))
    .slice(0, limit)
    .map(([label, count]) => ({ label, count }));
}

export type EmployerLink = { label: string; count: number; href: string | null };

export function employerStats(employer: Employer, allJobs: Job[]) {
  const professions: EmployerLink[] = topCounts(employer.jobs.map((j) => j.profession), 8).map(
    (item) => ({
      ...item,
      href: isCategoryEligible(allJobs, item.label, null) ? categoryPath(item.label, null) : null,
    }),
  );
  const districts: EmployerLink[] = topCounts(employer.jobs.map((j) => j.district), 8).map(
    (item) => ({
      ...item,
      href: isCategoryEligible(allJobs, null, item.label) ? categoryPath(null, item.label) : null,
    }),
  );
  const cities = topCounts(employer.jobs.map((j) => j.city).filter(Boolean), 10);
  return { count: employer.jobs.length, professions, districts, cities, salaries: salaryStats(employer.jobs) };
}

export type SalaryRow = { profession: string; samples: number; min: number; max: number; median: number };

/** Salários mensais anunciados nas vagas (valor médio de cada faixa). Só profissões com ≥ 3 amostras. */
function salaryStats(jobs: Job[]): SalaryRow[] {
  const byProfession = new Map<string, number[]>();
  for (const job of jobs) {
    const parsed = parseAnnouncedSalary(job.salary);
    if (!parsed || parsed.unitText !== "MONTH") continue;
    const value =
      parsed.value ??
      (parsed.minValue != null && parsed.maxValue != null
        ? (parsed.minValue + parsed.maxValue) / 2
        : undefined);
    if (!value || value < 500 || value > 100000) continue;
    const list = byProfession.get(job.profession) ?? [];
    list.push(value);
    byProfession.set(job.profession, list);
  }
  const rows: SalaryRow[] = [];
  for (const [profession, values] of byProfession) {
    if (values.length < 3) continue;
    values.sort((a, b) => a - b);
    rows.push({
      profession,
      samples: values.length,
      min: values[0],
      max: values[values.length - 1],
      median: values[Math.floor(values.length / 2)],
    });
  }
  return rows.sort((a, b) => b.samples - a.samples).slice(0, 6);
}

export function formatMoney(value: number) {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}

function listLabels(items: { label: string }[], max = 3) {
  const labels = items.slice(0, max).map((item) => item.label);
  if (labels.length <= 1) return labels.join("");
  return `${labels.slice(0, -1).join(", ")} e ${labels[labels.length - 1]}`;
}

export function employerIntro(employer: Employer, stats: ReturnType<typeof employerStats>) {
  const plural = stats.count === 1 ? "vaga aberta" : "vagas abertas";
  return (
    `${employer.name} tem ${stats.count} ${plural} no VagaSaúde, sobretudo em ` +
    `${listLabels(stats.professions)}` +
    (stats.districts.length ? `, com destaque para ${listLabels(stats.districts)}` : "") +
    ". As vagas são atualizadas todos os dias a partir de fontes oficiais e dos sites de " +
    "recrutamento dos empregadores; a candidatura é sempre feita no canal oficial indicado em cada vaga."
  );
}

export function employerFaq(employer: Employer, stats: ReturnType<typeof employerStats>) {
  const faq: Array<{ q: string; a: string }> = [
    {
      q: `Quantas vagas abertas existem em ${employer.name}?`,
      a: `Neste momento há ${stats.count} ${stats.count === 1 ? "vaga ativa" : "vagas ativas"} de ${employer.name} no VagaSaúde. O número muda todos os dias, à medida que novas vagas são publicadas e outras encerram.`,
    },
    {
      q: `Que profissionais ${employer.name} está contratando?`,
      a: `As áreas com mais vagas são ${stats.professions.map((p) => `${p.label} (${p.count})`).slice(0, 5).join(", ")}.`,
    },
  ];
  if (stats.districts.length) {
    faq.push({
      q: `Em que estados ${employer.name} tem vagas?`,
      a: `Há vagas sobretudo em ${stats.districts.map((d) => `${d.label} (${d.count})`).slice(0, 6).join(", ")}${
        stats.cities.length ? `; as cidades com mais vagas são ${listLabels(stats.cities, 4)}` : ""
      }.`,
    });
  }
  if (stats.salaries.length) {
    const top = stats.salaries[0];
    faq.push({
      q: `Quanto paga ${employer.name}?`,
      a: `Entre as vagas que publicam salário, a remuneração mensal mediana em ${top.profession} é de ${formatMoney(top.median)} (de ${formatMoney(top.min)} a ${formatMoney(top.max)}, em ${top.samples} vagas). Muitas vagas não divulgam o salário; confirme sempre no anúncio.`,
    });
  }
  faq.push({
    q: `Como me candidato a uma vaga em ${employer.name}?`,
    a: `Abra a vaga que você quer e use o botão de candidatura: ele leva ao canal oficial (site de carreiras da empresa ou plataforma de recrutamento). O VagaSaúde não cobra nada nem intermedia candidaturas.`,
  });
  return faq;
}

/** lastmod real: vaga mais recente da empresa. */
export function employerLastmod(employer: Employer, fallback: Date) {
  const now = Date.now();
  let newest = 0;
  for (const job of employer.jobs) {
    const t = validLastmodMs(job.publishedAt, now);
    if (t != null && t <= now && t > newest) newest = t;
  }
  return newest ? new Date(newest) : fallback;
}

/**
 * E14c (03/12, pedido do utilizador «sim, avança com a E14c»): as 10 empresas com mais vagas recebem title e H1 para a
 * pesquisa «<marca> trabalhe conosco», um resumo com números do catálogo e o JSON-LD FAQPage. Lista configurável aqui:
 * slug da página → nome curto da marca (como as pessoas pesquisam). As outras empresas ficam como estavam.
 */
export const TRABALHE_CONOSCO: Readonly<Record<string, string>> = {
  "rede-d-or": "Rede D'Or",
  "hapvida-notredame-intermedica": "Hapvida",
  "rd-saude-raia-drogasil": "Raia Drogasil",
  dasa: "Dasa",
  "rede-mater-dei-de-saude": "Mater Dei",
  "rede-santa-catarina": "Rede Santa Catarina",
  "grupo-fleury": "Fleury",
  "irssl-instituto-de-responsabilidade-social-sirio-libanes": "Sírio-Libanês (IRSSL)",
  "santa-casa-de-misericordia-de-belo-horizonte": "Santa Casa BH",
  "santa-casa-de-misericordia-de-sao-paulo": "Santa Casa de São Paulo",
};

/** Marcas que em pt-BR levam artigo masculino («no Fleury», «do Sírio-Libanês», «O Mater Dei»). */
const MASCULINE_BRANDS = new Set(["Fleury", "Sírio-Libanês (IRSSL)", "Mater Dei"]);
const masc = (brand: string) => MASCULINE_BRANDS.has(brand);
/** «na Hapvida» / «no Fleury». */
export const emBrand = (brand: string) => `${masc(brand) ? "no" : "na"} ${brand}`;
/** «da Hapvida» / «do Fleury». */
export const deBrand = (brand: string) => `${masc(brand) ? "do" : "da"} ${brand}`;
/** «A Hapvida» / «O Fleury». */
export const artBrand = (brand: string) => `${masc(brand) ? "O" : "A"} ${brand}`;

export function trabalheConoscoBrand(slug: string): string | null {
  return TRABALHE_CONOSCO[slug] ?? null;
}

function vagasAbertas(count: number) {
  return `${count} ${count === 1 ? "vaga aberta" : "vagas abertas"}`;
}

/** H1: «Vagas Hapvida — trabalhe conosco: 1257 vagas abertas». */
export function trabalheConoscoHeading(brand: string, count: number): string {
  return count >= 1 ? `Vagas ${brand} — trabalhe conosco: ${vagasAbertas(count)}` : `Vagas ${brand} — trabalhe conosco`;
}

/**
 * <title> com no máximo 60 caracteres: com a marca do site se couber, senão sem ela (absolute), senão versão curta
 * «Vagas <marca> — trabalhe conosco (N)».
 */
export function trabalheConoscoTitle(brand: string, count: number, siteName: string): { title: string; absolute: boolean } {
  const full = trabalheConoscoHeading(brand, count);
  if (`${full} | ${siteName}`.length <= 60) return { title: full, absolute: false };
  if (full.length <= 60) return { title: full, absolute: true };
  return { title: count >= 1 ? `Vagas ${brand} — trabalhe conosco (${count})` : `Vagas ${brand} — trabalhe conosco`, absolute: true };
}

const CONTRACT_LABELS: Array<[RegExp, string]> = [
  [/^(clt|efetiv)/i, "CLT"],
  [/^tempor/i, "temporário"],
  [/^est[aá]gio/i, "estágio"],
  [/^pj\b/i, "PJ"],
  [/^aut[oô]nom/i, "autônomo"],
  [/^jovem aprendiz/i, "jovem aprendiz"],
];

/** Tipos de contrato indicados nas vagas (só os reconhecidos; as que não indicam ficam de fora). */
export function contractMix(jobs: Array<{ contract?: string | null }>): Array<{ label: string; count: number }> {
  const map = new Map<string, number>();
  for (const job of jobs) {
    const raw = (job.contract || "").trim();
    const hit = CONTRACT_LABELS.find(([re]) => re.test(raw));
    if (hit) map.set(hit[1], (map.get(hit[1]) ?? 0) + 1);
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1]).map(([label, count]) => ({ label, count }));
}

type SummaryStats = {
  count: number;
  professions: Array<{ label: string; count: number }>;
  cities: Array<{ label: string; count: number }>;
  salaries: SalaryRow[];
};

/** Resumo em frases curtas, só com dados do catálogo (substitui a introdução genérica nas 10 empresas). */
export function trabalheConoscoSummary(
  brand: string,
  stats: SummaryStats,
  contracts: Array<{ label: string; count: number }>,
): string[] {
  const out: string[] = [];
  // «Outros» não diz nada a quem lê: fica de fora da lista de cargos.
  const roles = stats.professions
    .filter((p) => p.label !== "Outros")
    .slice(0, 5)
    .map((p) => `${p.label} (${p.count})`);
  if (roles.length) out.push(`Cargos com mais vagas abertas ${emBrand(brand)}: ${roles.join(", ")}.`);
  const cities = stats.cities.slice(0, 3).map((c) => `${c.label} (${c.count})`);
  if (cities.length) out.push(`Cidades com mais vagas: ${cities.join(", ")}.`);
  const known = contracts.reduce((sum, c) => sum + c.count, 0);
  if (known > 0) {
    const mix = contracts.slice(0, 4).map((c) => `${c.label} (${c.count})`).join(", ");
    out.push(
      `Tipo de contrato indicado: ${mix}${known < stats.count ? `; ${stats.count - known} vagas não informam o regime` : ""}.`,
    );
  }
  if (stats.salaries.length) {
    const samples = stats.salaries.reduce((sum, r) => sum + r.samples, 0);
    const min = Math.min(...stats.salaries.map((r) => r.min));
    const max = Math.max(...stats.salaries.map((r) => r.max));
    out.push(`Nas ${samples} vagas que publicam salário, os valores vão de ${formatMoney(min)} a ${formatMoney(max)} por mês.`);
  }
  out.push("A candidatura é feita sempre no canal oficial indicado em cada vaga; o VagaSaúde não cobra nada.");
  return out;
}

/** Pergunta extra para as 10 empresas: «A Hapvida tem vagas na área de Enfermagem?» (a área com mais vagas). */
export function trabalheConoscoFaqExtra(brand: string, stats: SummaryStats): { q: string; a: string } | null {
  const top = stats.professions.find((p) => p.label !== "Outros");
  if (!top) return null;
  const where = stats.cities.slice(0, 3).map((c) => c.label);
  return {
    // A «profissão» é uma área (Enfermagem, Técnico de Saúde): «tem vagas na área de…» lê-se bem para todas.
    q: `${artBrand(brand)} tem vagas na área de ${top.label}?`,
    a: `Sim. Hoje há ${top.count} ${top.count === 1 ? "vaga aberta" : "vagas abertas"} ${deBrand(brand)} na área de ${top.label}${
      where.length ? `, sobretudo em ${listLabels(where.map((label) => ({ label })), 3)}` : ""
    }. Veja a lista abaixo e candidate-se pelo link de cada vaga.`,
  };
}
