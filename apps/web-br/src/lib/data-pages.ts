import { cache } from "react";
import type { Job } from "@/lib/jobs";
import { getListingJobs } from "@/lib/jobs-data";
import { listAllStoredJobs } from "@/lib/job-store";
import {
  categoryPath,
  filterJobsForCategory,
  isCategoryEligible,
  isCategoryIndexable,
  toCategorySlug,
} from "@/lib/categories";
import { listEmployers, type Employer } from "@/lib/employers";
import { validLastmodMs } from "@/lib/lastmod";
import { salaryRoleForTitle, salaryPath, listSalaryPages } from "@/lib/salary-observatory";

/**
 * Páginas de dados do catálogo (/dados/...): empregadores por profissão e estado, escalas
 * de trabalho (12x36 etc.) e vagas abertas a PCD. Tudo calculado em runtime sobre as vagas
 * ativas (mesma lista das listagens, sem concursos); a escala e o PCD vêm do texto do anúncio.
 */

/** Mínimo de vagas para mostrar um número ou uma linha. */
export const DATA_MIN = 5;
const NATIONAL = "Brasil";

/** Profissões (e sub-profissões) apresentadas, por ordem de procura. */
export const DATA_ROLES = [
  "Técnico de Enfermagem",
  "Auxiliar de Enfermagem",
  "Enfermeiro",
  "Farmácia",
  "Medicina",
  "Fisioterapia",
  "Técnico de Saúde",
  "Nutrição",
  "Psicologia",
  "Administrativo",
] as const;

/** Nome da profissão em linguagem de pesquisa. */
export const ROLE_TITLE: Record<string, string> = {
  "Técnico de Enfermagem": "técnico de enfermagem",
  "Auxiliar de Enfermagem": "auxiliar de enfermagem",
  Enfermeiro: "enfermeiro",
  Farmácia: "farmácia",
  Medicina: "medicina",
  Fisioterapia: "fisioterapia",
  "Técnico de Saúde": "técnico de saúde",
  Nutrição: "nutrição",
  Psicologia: "psicologia",
  Administrativo: "administrativo",
};

export type Flags = {
  twelve: boolean;
  six1: boolean;
  five2: boolean;
  plantao: boolean;
  pcd: boolean;
  pcdExclusive: boolean;
};

function fold(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

const RE_12X36 = /\b12\s*[x×]\s*36\b/;
const RE_6X1 = /\b6\s*[x×]\s*1\b/;
const RE_5X2 = /\b5\s*[x×]\s*2\b/;
const RE_PLANTAO = /plantao|plantoes|plantonista/;
const PCD = "(?:\\bpcds?\\b|pessoas? com deficiencia)";
/**
 * Vaga aberta a PCD: o título ou uma frase do anúncio liga a vaga a PCD («vaga também para
 * PCD», «exclusiva para PCD», «esta vaga também é para você»). Textos genéricos de diversidade
 * («valorizamos raça, etnia, deficiência…») não contam.
 */
const RE_PCD_TITLE = new RegExp(PCD);
const RE_PCD_BODY = new RegExp(
  `(?:vagas?|exclusiv[oa]s?|disponive[li]s?|elegivel|afirmativa|destinada|aberta|reservada)[^.\\n]{0,70}${PCD}` +
    `|${PCD}[^.\\n]{0,50}(?:esta vaga|vagas?|candidat|exclusiv)`,
);
const RE_PCD_EXCLUSIVE = new RegExp(`exclusiv[oa]s?[^.\\n]{0,40}${PCD}|${PCD}[^.\\n]{0,20}exclusiv`);

export function flagsFor(title: string, body: string): Flags {
  const t = fold(title);
  const text = fold(`${title}\n${body}`);
  const pcd = RE_PCD_TITLE.test(t) || RE_PCD_BODY.test(text);
  return {
    twelve: RE_12X36.test(text),
    six1: RE_6X1.test(text),
    five2: RE_5X2.test(text),
    plantao: RE_PLANTAO.test(text),
    pcd,
    pcdExclusive: pcd && RE_PCD_EXCLUSIVE.test(text),
  };
}

/** Sinais por vaga ativa (chave = slug), calculados uma vez por lista de vagas. */
const flagCache = new WeakMap<Job[], Map<string, Flags>>();

async function getFlags(jobs: Job[]) {
  const cached = flagCache.get(jobs);
  if (cached) return cached;
  const wanted = new Set(jobs.map((job) => job.slug));
  const map = new Map<string, Flags>();
  for (const stored of await listAllStoredJobs()) {
    if (stored.status !== "published" || !wanted.has(stored.slug) || map.has(stored.slug)) continue;
    map.set(stored.slug, flagsFor(stored.title, `${stored.description ?? ""}\n${stored.requirements ?? ""}`));
  }
  flagCache.set(jobs, map);
  return map;
}

export type EmployerRow = { name: string; path: string; count: number };

function rankEmployers(jobs: Job[], bySlug: Map<string, Employer>, limit: number): EmployerRow[] {
  const counts = new Map<string, number>();
  for (const job of jobs) {
    const slug = toCategorySlug(job.company || "");
    if (!bySlug.has(slug)) continue;
    counts.set(slug, (counts.get(slug) ?? 0) + 1);
  }
  return [...counts.entries()]
    .filter(([, count]) => count >= DATA_MIN)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt"))
    .slice(0, limit)
    .map(([slug, count]) => {
      const employer = bySlug.get(slug)!;
      return { name: employer.name, path: employer.path, count };
    });
}

function tallyBy(jobs: Job[], key: (job: Job) => string | null | undefined) {
  const map = new Map<string, Job[]>();
  for (const job of jobs) {
    const value = key(job)?.trim();
    if (!value) continue;
    const list = map.get(value);
    if (list) list.push(job);
    else map.set(value, [job]);
  }
  return map;
}

function statesByVolume(jobs: Job[]) {
  return [...tallyBy(jobs, (job) => (job.district === NATIONAL ? null : job.district))]
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "pt"))
    .map(([state, list]) => ({ state, jobs: list }));
}

/** Link para a landing de vagas só se existir e for indexável (≥ 5 vagas). */
function landingHref(jobs: Job[], profession: string | null, district: string | null) {
  if (!isCategoryEligible(jobs, profession, district)) return null;
  if (!isCategoryIndexable(filterJobsForCategory(jobs, profession, district).length)) return null;
  return categoryPath(profession, district);
}

/** Data da vaga mais recente (lastmod real das páginas de dados). */
function newestPublished(jobs: Job[]) {
  const now = Date.now();
  let newest = 0;
  for (const job of jobs) {
    const t = validLastmodMs(job.publishedAt, now);
    if (t != null && t <= now && t > newest) newest = t;
  }
  return newest ? new Date(newest) : new Date(now);
}

export const getDataContext = cache(async () => {
  const jobs = await getListingJobs();
  const employers = listEmployers(jobs);
  const bySlug = new Map(employers.map((employer) => [employer.slug, employer]));
  return { jobs, employers, bySlug, generatedAt: new Date(), lastmod: newestPublished(jobs) };
});

export async function getDataPagesLastmod() {
  return (await getDataContext()).lastmod;
}

/* -------------------------------------------------- 1. Quem mais contrata */

export type RoleBlock = {
  role: string;
  total: number;
  jobsHref: string | null;
  salaryHref: string | null;
  employers: EmployerRow[];
  states: Array<{
    state: string;
    total: number;
    jobsHref: string | null;
    employers: EmployerRow[];
  }>;
};

export type StateBlock = {
  state: string;
  total: number;
  jobsHref: string | null;
  employers: Array<EmployerRow & { topRole: string | null }>;
};

export const getEmployersRanking = cache(async () => {
  const { jobs, employers, bySlug, generatedAt, lastmod } = await getDataContext();
  const salaryPages = await listSalaryPages();

  const roles: RoleBlock[] = [];
  for (const role of DATA_ROLES) {
    const roleJobs = filterJobsForCategory(jobs, role, null);
    const top = rankEmployers(roleJobs, bySlug, 10);
    if (roleJobs.length < DATA_MIN * 2 || top.length === 0) continue;
    const salaryRole = salaryRoleForTitle(ROLE_TITLE[role]);
    const salaryHref =
      salaryRole && salaryPages.some((page) => !page.district && page.role.slug === salaryRole.slug)
        ? salaryPath(salaryRole)
        : null;
    const states = statesByVolume(roleJobs)
      .slice(0, 6)
      .map(({ state, jobs: stateJobs }) => ({
        state,
        total: stateJobs.length,
        jobsHref: landingHref(jobs, role, state),
        employers: rankEmployers(stateJobs, bySlug, 5),
      }))
      .filter((block) => block.employers.length > 0);
    roles.push({
      role,
      total: roleJobs.length,
      jobsHref: landingHref(jobs, role, null),
      salaryHref,
      employers: top,
      states,
    });
  }

  const states: StateBlock[] = statesByVolume(jobs)
    .slice(0, 10)
    .map(({ state, jobs: stateJobs }) => ({
      state,
      total: stateJobs.length,
      jobsHref: landingHref(jobs, null, state),
      employers: rankEmployers(stateJobs, bySlug, 8).map((row) => {
        const mine = stateJobs.filter((job) => toCategorySlug(job.company || "") === toCategorySlug(row.name));
        const topRole = [...tallyBy(mine, (job) => job.profession)].sort((a, b) => b[1].length - a[1].length)[0];
        return { ...row, topRole: topRole && topRole[1].length >= DATA_MIN ? topRole[0] : null };
      }),
    }))
    .filter((block) => block.employers.length > 0);

  return { generatedAt, lastmod, total: jobs.length, employerPages: employers.length, roles, states };
});

/* ----------------------------------------------- 2. Escalas (12x36, 6x1, 5x2) */

export type ScaleCut = {
  label: string;
  href: string | null;
  total: number;
  twelve: number;
  six1: number;
  five2: number;
  plantao: number;
};

function cut(label: string, href: string | null, list: Job[], flags: Map<string, Flags>): ScaleCut {
  const c: ScaleCut = { label, href, total: list.length, twelve: 0, six1: 0, five2: 0, plantao: 0 };
  for (const job of list) {
    const f = flags.get(job.slug);
    if (!f) continue;
    if (f.twelve) c.twelve++;
    if (f.six1) c.six1++;
    if (f.five2) c.five2++;
    if (f.plantao) c.plantao++;
  }
  return c;
}

export const getScalesData = cache(async () => {
  const { jobs, bySlug, generatedAt, lastmod } = await getDataContext();
  const flags = await getFlags(jobs);
  const overall = cut("Todas", null, jobs, flags);
  const anyScale = jobs.filter((job) => {
    const f = flags.get(job.slug);
    return f && (f.twelve || f.six1 || f.five2);
  }).length;

  const byRole: ScaleCut[] = DATA_ROLES.map((role) =>
    cut(role, landingHref(jobs, role, null), filterJobsForCategory(jobs, role, null), flags),
  ).filter((row) => row.total >= DATA_MIN * 4 && row.twelve + row.six1 + row.five2 >= DATA_MIN);

  const byState: ScaleCut[] = statesByVolume(jobs)
    .slice(0, 12)
    .map(({ state, jobs: list }) => cut(state, landingHref(jobs, null, state), list, flags))
    .filter((row) => row.twelve >= DATA_MIN);
  byState.sort((a, b) => b.twelve - a.twelve);

  const twelveJobs = jobs.filter((job) => flags.get(job.slug)?.twelve);
  const employers = rankEmployers(twelveJobs, bySlug, 15);
  const employerShare = employers.map((row) => {
    const all = jobs.filter((job) => toCategorySlug(job.company || "") === toCategorySlug(row.name)).length;
    return { ...row, total: all };
  });

  // 12x36 por profissão: as 3 profissões com mais vagas 12x36 e os estados com mais.
  const roleStates = DATA_ROLES.map((role) => {
    const list = twelveJobs.filter((job) => filterJobsForCategory([job], role, null).length > 0);
    return {
      role,
      total: list.length,
      jobsHref: landingHref(jobs, role, null),
      states: statesByVolume(list)
        .filter((entry) => entry.jobs.length >= DATA_MIN)
        .slice(0, 5)
        .map((entry) => ({ state: entry.state, count: entry.jobs.length, href: landingHref(jobs, role, entry.state) })),
    };
  })
    .filter((row) => row.total >= DATA_MIN * 2 && row.states.length > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 6);

  return { generatedAt, lastmod, overall, anyScale, byRole, byState, employers: employerShare, roleStates };
});

/* ----------------------------------------------------------------- 3. PCD */

export type PcdCut = { label: string; href: string | null; total: number; pcd: number };

export const getPcdData = cache(async () => {
  const { jobs, bySlug, generatedAt, lastmod } = await getDataContext();
  const flags = await getFlags(jobs);
  const pcdJobs = jobs.filter((job) => flags.get(job.slug)?.pcd);
  const exclusive = pcdJobs.filter((job) => flags.get(job.slug)?.pcdExclusive).length;
  const pcdCut = (label: string, href: string | null, list: Job[]): PcdCut => ({
    label,
    href,
    total: list.length,
    pcd: list.filter((job) => flags.get(job.slug)?.pcd).length,
  });

  const byRole = DATA_ROLES.map((role) => pcdCut(role, landingHref(jobs, role, null), filterJobsForCategory(jobs, role, null)))
    .filter((row) => row.pcd >= DATA_MIN)
    .sort((a, b) => b.pcd - a.pcd);
  const byState = statesByVolume(jobs)
    .map(({ state, jobs: list }) => pcdCut(state, landingHref(jobs, null, state), list))
    .filter((row) => row.pcd >= DATA_MIN)
    .sort((a, b) => b.pcd - a.pcd)
    .slice(0, 12);
  const employers = rankEmployers(pcdJobs, bySlug, 15).map((row) => ({
    ...row,
    total: jobs.filter((job) => toCategorySlug(job.company || "") === toCategorySlug(row.name)).length,
  }));
  const cities = [...tallyBy(pcdJobs, (job) => (job.city && job.district !== NATIONAL ? `${job.city} (${job.district})` : null))]
    .filter(([, list]) => list.length >= DATA_MIN)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 10)
    .map(([label, list]) => ({ label, count: list.length }));

  return {
    generatedAt,
    lastmod,
    total: jobs.length,
    pcd: pcdJobs.length,
    exclusive,
    byRole,
    byState,
    employers,
    cities,
    roleLinks: DATA_ROLES.map((role) => ({ role, href: landingHref(jobs, role, null) })).filter((r) => r.href),
  };
});
