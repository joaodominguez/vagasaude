export type JobSourceMeta = {
  id: string;
  name: string;
  shortName: string;
  url: string;
  sector: "Público" | "Privado" | "Concertado";
  /** Sem logótipo, o cartão de parceiros mostra o nome. */
  logo?: string;
};

/**
 * Fuentes activas (14/12/2026). Sin logotipo: no tenemos autorización de las entidades para usar sus marcas.
 * Las fuentes bloqueadas o sin lista de vacantes (IMSS, Farmacias de Similares, Médica Sur…) no figuran aquí.
 */
export const JOB_SOURCES: JobSourceMeta[] = [
  {
    id: "hospital-angeles",
    name: "Hospital Ángeles — Talento (vacantes)",
    shortName: "Hospital Ángeles",
    url: "https://talento.hospitalangeles.com/vacantes/",
    sector: "Privado",
  },
  {
    id: "dof-vacantes",
    name: "Diario Oficial de la Federación — Vacantes",
    shortName: "DOF",
    url: "https://dof.gob.mx/sumario_vacantes.xml",
    sector: "Público",
  },
];

export const SOURCE_META = Object.fromEntries(
  JOB_SOURCES.map((source) => [
    source.id,
    { name: source.name, url: source.url, sector: source.sector },
  ]),
) as Record<string, { name: string; url: string; sector: string }>;

/** Fuentes que publican vacantes de muchos empleadores (boletines oficiales, bolsas, agregadores): nunca logotipo. */
const MULTI_EMPLOYER_SOURCES = new Set(["dof-vacantes"]);
const ANONYMOUS_COMPANY_RE = /anunciante|confidencial|bolsa de empleo|vacante v[ií]a/i;

function compactName(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Logotipo del empleador para el JobPosting (hiringOrganization.logo, sameAs): solo cuando la fuente ES
 * el empleador de la vacante (fuente «DomusVi» y empresa «DomusVi»). Las fuentes que son boletines,
 * bolsas o agregadores publican vacantes de muchas empresas: ahí no hay logotipo.
 */
export function employerLogo(job: { source?: string | null; company?: string | null }) {
  if (!job.source || !job.company) return null;
  if (MULTI_EMPLOYER_SOURCES.has(job.source) || ANONYMOUS_COMPANY_RE.test(job.company)) return null;
  const source = JOB_SOURCES.find((s) => s.id === job.source);
  if (!source?.logo) return null;
  const company = compactName(job.company);
  const short = compactName(source.shortName);
  const full = compactName(source.name);
  if (short.length < 3 || company.length < 3) return null;
  const matches = company.includes(short) || short.includes(company) || full.includes(company);
  return matches ? { logo: source.logo, url: source.url } : null;
}
