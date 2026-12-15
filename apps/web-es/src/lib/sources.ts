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
 * Fuentes activas (14/12/2026). Logotipos oficiales de las entidades (public/partners), como en los demás portales.
 * Las fuentes bloqueadas o sin lista de vacantes (IMSS, Farmacias de Similares…) no figuran aquí.
 * 14/12/2026: TecSalud (jobs.tec.mx) y las cuentas Pandapé de LM Polanco, AXA Keralty y Médica Sur.
 */
export const JOB_SOURCES: JobSourceMeta[] = [
  {
    id: "hospital-angeles",
    name: "Hospital Ángeles — Talento (vacantes)",
    shortName: "Hospital Ángeles",
    url: "https://talento.hospitalangeles.com/vacantes/",
    sector: "Privado",
    logo: "/partners/hospital-angeles.png",
  },
  {
    id: "tecsalud",
    name: "TecSalud — Empleo (jobs.tec.mx)",
    shortName: "TecSalud",
    url: "https://jobs.tec.mx/tec-salud/",
    sector: "Privado",
    logo: "/partners/tecsalud.svg",
  },
  {
    id: "lm-polanco",
    name: "Laboratorio Médico Polanco — Trabaja con nosotros",
    shortName: "Laboratorio Médico Polanco",
    url: "https://lmpolanco.pandape.computrabajo.com/Vacancies",
    sector: "Privado",
    logo: "/partners/lm-polanco.png",
  },
  {
    id: "axa-keralty",
    name: "AXA Keralty — Trabaja con nosotros",
    shortName: "AXA Keralty",
    url: "https://axa-keralty.pandape.computrabajo.com/Vacancies",
    sector: "Privado",
    logo: "/partners/axa-keralty.png",
  },
  {
    id: "medica-sur",
    name: "Médica Sur — Trabaja con nosotros",
    shortName: "Médica Sur",
    url: "https://medicasur.pandape.computrabajo.com/Vacancies",
    sector: "Privado",
    logo: "/partners/medica-sur.svg",
  },
  {
    id: "hospitales-mac",
    name: "Hospitales MAC — Trabaja con nosotros",
    shortName: "Hospitales MAC",
    url: "https://hospitalesmac.pandape.computrabajo.com/Vacancies",
    sector: "Privado",
    logo: "/partners/hospitales-mac.png",
  },
  {
    id: "grupo-consulmed",
    name: "Grupo Consulmed — Trabaja con nosotros",
    shortName: "Grupo Consulmed",
    url: "https://grupo-consulmed.pandape.computrabajo.com/Vacancies",
    sector: "Privado",
    logo: "/partners/grupo-consulmed.jpg",
  },
  {
    id: "hospital-joya",
    name: "Hospital Joya — Trabaja con nosotros",
    shortName: "Hospital Joya",
    url: "https://grupomedicojoya.pandape.computrabajo.com/Vacancies",
    sector: "Privado",
    logo: "/partners/hospital-joya.png",
  },
  {
    id: "laboratorios-santa-maria",
    name: "Laboratorios Santa María — Trabaja con nosotros",
    shortName: "Laboratorios Santa María",
    url: "https://laboratorios-santa-maria.pandape.computrabajo.com/Vacancies",
    sector: "Privado",
    logo: "/partners/laboratorios-santa-maria.png",
  },
  {
    id: "bupa-mx",
    name: "Bupa México — Trabaja con nosotros",
    shortName: "Bupa México",
    url: "https://bupa.pandape.computrabajo.com/Vacancies",
    sector: "Privado",
    logo: "/partners/bupa-mx.png",
  },
  {
    id: "santa-carmen",
    name: "Médica Santa Carmen — Trabaja con nosotros",
    shortName: "Médica Santa Carmen",
    url: "https://santacarmen.pandape.computrabajo.com/Vacancies",
    sector: "Privado",
    logo: "/partners/santa-carmen.png",
  },
  {
    id: "hospital-espanol-veracruz",
    name: "Hospital Español de Veracruz — Trabaja con nosotros",
    shortName: "Hospital Español de Veracruz",
    url: "https://hospital-espanol-veracruz.pandape.computrabajo.com/Vacancies",
    sector: "Privado",
    logo: "/partners/hospital-espanol-veracruz.jpg",
  },
  {
    id: "corporativo-hospital-satelite",
    name: "Hospital Satélite — Trabaja con nosotros",
    shortName: "Hospital Satélite",
    url: "https://corporativo-hospital-satelite.pandape.computrabajo.com/Vacancies",
    sector: "Privado",
    logo: "/partners/corporativo-hospital-satelite.png",
  },
  {
    id: "farmacias-similares",
    name: "Farmacias Similares — Bolsa de trabajo",
    shortName: "Farmacias Similares",
    url: "https://farmacias-similares.pandape.computrabajo.com/Vacancies",
    sector: "Privado",
  },
  {
    id: "dof-vacantes",
    name: "Diario Oficial de la Federación — Vacantes",
    shortName: "DOF",
    url: "https://dof.gob.mx/sumario_vacantes.xml",
    sector: "Público",
    logo: "/partners/dof.png",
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
