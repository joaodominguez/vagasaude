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

const ANONYMOUS_RE = /anunciante|confidencial|an[oó]nim|no divulgad|no informad|empresa del sector|bolsa de trabajo|v[ií]a (sne|dof)/i;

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
  list.sort((a, b) => b.jobs.length - a.jobs.length || a.name.localeCompare(b.name, "es"));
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
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"))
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
    if (!value || value < 3000 || value > 100000) continue;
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
  return value.toLocaleString("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });
}

function listLabels(items: { label: string }[], max = 3) {
  const labels = items.slice(0, max).map((item) => item.label);
  if (labels.length <= 1) return labels.join("");
  return `${labels.slice(0, -1).join(", ")} y ${labels[labels.length - 1]}`;
}

export function employerIntro(employer: Employer, stats: ReturnType<typeof employerStats>) {
  const plural = stats.count === 1 ? "vacante activa" : "vacantes activas";
  return (
    `${employer.name} tiene ${stats.count} ${plural} en Empleo Salud, sobre todo en ` +
    `${listLabels(stats.professions)}` +
    (stats.districts.length ? `, sobre todo en ${listLabels(stats.districts)}` : "") +
    ". Las vacantes se actualizan cada día a partir de fuentes oficiales y de las webs de empleo " +
    "de los empleadores; la inscripción se hace siempre en el canal oficial indicado en cada vacante."
  );
}

export function employerFaq(employer: Employer, stats: ReturnType<typeof employerStats>) {
  const faq: Array<{ q: string; a: string }> = [
    {
      q: `¿Cuántas vacantes tiene ${employer.name}?`,
      a: `Ahora mismo hay ${stats.count} ${stats.count === 1 ? "vacante activa" : "vacantes activas"} de ${employer.name} en Empleo Salud. La cifra cambia cada día, a medida que se publican nuevas vacantes y otras se cierran.`,
    },
    {
      q: `¿Qué profesionales busca ${employer.name}?`,
      a: `Las áreas con más vacantes son ${stats.professions.map((p) => `${p.label} (${p.count})`).slice(0, 5).join(", ")}.`,
    },
  ];
  if (stats.districts.length) {
    faq.push({
      q: `¿En qué estados tiene vacantes ${employer.name}?`,
      a: `Hay vacantes sobre todo en ${stats.districts.map((d) => `${d.label} (${d.count})`).slice(0, 6).join(", ")}${
        stats.cities.length ? `; las localidades con más vacantes son ${listLabels(stats.cities, 4)}` : ""
      }.`,
    });
  }
  if (stats.salaries.length) {
    const top = stats.salaries[0];
    faq.push({
      q: `¿Cuánto paga ${employer.name}?`,
      a: `Entre las vacantes que publican salario, la retribución mensual mediana en ${top.profession} es de ${formatMoney(top.median)} (de ${formatMoney(top.min)} a ${formatMoney(top.max)}, en ${top.samples} vacantes). Muchas vacantes no publican el salario; compruébalo siempre en el anuncio.`,
    });
  }
  faq.push({
    q: `¿Cómo me inscribo en una vacante de ${employer.name}?`,
    a: `Abre la vacante que te interese y usa el botón de inscripción: te lleva al canal oficial (web de empleo de la empresa o plataforma de selección). Empleo Salud no cobra nada ni intermedia en las candidaturas.`,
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
