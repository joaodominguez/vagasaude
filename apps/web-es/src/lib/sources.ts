export type JobSourceMeta = {
  id: string;
  name: string;
  shortName: string;
  url: string;
  sector: "Público" | "Privado" | "Concertado";
  /** Sem logótipo, o cartão de parceiros mostra o nome. */
  logo?: string;
};

export const JOB_SOURCES: JobSourceMeta[] = [
  {
    id: "boe",
    name: "BOE — Oposiciones y concursos sanitarios",
    shortName: "BOE",
    url: "https://www.boe.es/diario_boe/",
    sector: "Público",
    logo: "/partners/boe.png",
  },
  {
    id: "osakidetza",
    name: "Osakidetza — Listas de contratación temporal",
    shortName: "Osakidetza",
    url: "https://www.osakidetza.euskadi.eus/contratacion-temporal/webosk00-procon/es/",
    sector: "Público",
    logo: "/partners/osakidetza.svg",
  },
  {
    id: "boja",
    name: "BOJA Andalucía — Convocatorias del SAS",
    shortName: "BOJA",
    url: "https://www.juntadeandalucia.es/boja/",
    sector: "Público",
    logo: "/partners/boja.png",
  },
  {
    id: "bocm",
    name: "BOCM Madrid — Convocatorias del SERMAS",
    shortName: "BOCM",
    url: "https://www.bocm.es/",
    sector: "Público",
    logo: "/partners/bocm.png",
  },
  {
    id: "dog",
    name: "DOG Galicia — Convocatorias del Sergas",
    shortName: "DOG",
    url: "https://www.xunta.gal/diario-oficial-galicia",
    sector: "Público",
    logo: "/partners/dog.png",
  },
  {
    id: "borm",
    name: "BORM Murcia — Convocatorias del SMS",
    shortName: "BORM",
    url: "https://www.borm.es/",
    sector: "Público",
    logo: "/partners/borm.png",
  },
  {
    id: "boib",
    name: "BOIB Baleares — Convocatorias del IB-Salut",
    shortName: "BOIB",
    url: "https://www.caib.es/eboibfront/",
    sector: "Público",
    logo: "/partners/boib.jpg",
  },
  {
    id: "doe",
    name: "DOE Extremadura — Convocatorias del SES",
    shortName: "DOE",
    url: "https://doe.juntaex.es/",
    sector: "Público",
    logo: "/partners/doe.png",
  },
  {
    id: "boc-canarias",
    name: "BOC Canarias — Convocatorias del SCS",
    shortName: "BOC Canarias",
    url: "https://www.gobiernodecanarias.org/boc/",
    sector: "Público",
    logo: "/partners/boc-canarias.svg",
  },
  {
    id: "bocyl",
    name: "BOCYL — Convocatorias de SACYL",
    shortName: "BOCYL",
    url: "https://bocyl.jcyl.es/",
    sector: "Público",
    logo: "/partners/bocyl.svg",
  },
  {
    id: "docm",
    name: "DOCM Castilla-La Mancha — Convocatorias del SESCAM",
    shortName: "DOCM",
    url: "https://docm.jccm.es/portaldocm/",
    sector: "Público",
    logo: "/partners/docm.svg",
  },
  {
    id: "amavir",
    name: "Amavir — Empleo",
    shortName: "Amavir",
    url: "https://empleo.amavir.es/jobs",
    sector: "Privado",
    logo: "/partners/amavir.png",
  },
  {
    id: "sne",
    name: "Sistema Nacional de Empleo — Vacantes en difusión",
    shortName: "SNE",
    url: "https://www.sistemanacionalempleo.es/OfertaDifusionWEB/",
    sector: "Público",
  },
  {
    id: "sanitas",
    name: "Sanitas — Empleo",
    shortName: "Sanitas",
    url: "https://empleo.sanitas.es/jobs",
    sector: "Privado",
    logo: "/partners/sanitas.svg",
  },
  {
    id: "anicura",
    name: "AniCura — Empleo",
    shortName: "AniCura",
    url: "https://empleo.anicura.es/jobs",
    sector: "Privado",
    logo: "/partners/anicura.svg",
  },
  {
    id: "ivc_evidensia",
    name: "IVC Evidensia — Empleo",
    shortName: "IVC Evidensia",
    url: "https://carreras.ivcevidensia.es/jobs",
    sector: "Privado",
    logo: "/partners/ivc-evidensia.png",
  },
  {
    id: "hospiten",
    name: "Hospiten — Empleo",
    shortName: "Hospiten",
    url: "https://jobs.hospiten.com/",
    sector: "Privado",
    logo: "/partners/hospiten.svg",
  },
  {
    id: "domusvi",
    name: "DomusVi — Empleo",
    shortName: "DomusVi",
    url: "https://empleo.domusvi.es/jobs",
    sector: "Privado",
    logo: "/partners/domusvi.png",
  },
  {
    id: "clece",
    name: "Clece — Empleo",
    shortName: "Clece",
    url: "https://canaldeempleo.es/CLECE",
    sector: "Privado",
    logo: "/partners/clece.png",
  },
  {
    id: "hla",
    name: "Grupo HLA — Empleo",
    shortName: "HLA",
    url: "https://trabajaconnosotros.grupohla.com/jobs",
    sector: "Privado",
    logo: "/partners/hla.png",
  },
  {
    id: "vithas",
    name: "Vithas — Empleo",
    shortName: "Vithas",
    url: "https://empleo.vithas.es/",
    sector: "Privado",
    logo: "/partners/vithas.svg",
  },
  {
    id: "clinicabaviera",
    name: "Clínica Baviera — Empleo",
    shortName: "Clínica Baviera",
    url: "https://empleo.clinicabaviera.com/jobs",
    sector: "Privado",
    logo: "/partners/clinicabaviera.png",
  },
  {
    id: "affidea",
    name: "Affidea México — Empleo",
    shortName: "Affidea",
    url: "https://affideaspain.recruitee.com/",
    sector: "Privado",
    logo: "/partners/affidea.svg",
  },
  {
    id: "matia",
    name: "Fundación Matia — Empleo",
    shortName: "Matia",
    url: "https://matia.teamtailor.com/jobs",
    sector: "Concertado",
    logo: "/partners/matia.png",
  },
  {
    id: "csi",
    name: "Consorci Sanitari Integral — Vacantes de empleo",
    shortName: "CSI",
    url: "https://www.csi.cat/treballa-amb-nosaltres/ofertes-de-feina/",
    sector: "Público",
    logo: "/partners/csi.svg",
  },
  {
    id: "cst",
    name: "Consorci Sanitari de Terrassa — Bolsa de trabajo",
    shortName: "CST",
    url: "https://cst.cat/es/bolsa-de-trabajo/",
    sector: "Público",
    logo: "/partners/cst.svg",
  },
  {
    id: "hospital_del_mar",
    name: "Hospital del Mar — Vacante pública de empleo",
    shortName: "Hospital del Mar",
    url: "https://www.hospitaldelmar.cat/ca/professionals/oferta-publica/",
    sector: "Público",
    logo: "/partners/hospital-del-mar.svg",
  },
  {
    id: "salut_emporda",
    name: "Fundació Salut Empordà — Vacantes de empleo",
    shortName: "Salut Empordà",
    url: "https://www.salutemporda.cat/ca/professionals-100/treballa-amb-nosaltres-100/ofertes-de-feina.html",
    sector: "Público",
    logo: "/partners/salut-emporda.png",
  },
  {
    id: "csdm",
    name: "Consorci Sanitari del Maresme — Vacantes de empleo",
    shortName: "CSdM",
    url: "https://www.csdm.cat/ca/el-consorci/ofertes-feina/",
    sector: "Público",
    logo: "/partners/csdm.svg",
  },
  {
    id: "clinic_barcelona",
    name: "Hospital Clínic de Barcelona — Vacantes de empleo",
    shortName: "Hospital Clínic",
    url: "https://jobs.clinicbarcelona.org/jobs",
    sector: "Público",
    logo: "/partners/clinic-barcelona.png",
  },
  {
    id: "althaia",
    name: "Fundació Althaia — Vacantes de empleo",
    shortName: "Althaia",
    url: "https://ext.althaia.cat/jobs",
    sector: "Concertado",
    logo: "/partners/althaia.jpg",
  },
  {
    id: "csa",
    name: "Consorci Sanitari de l'Anoia — Vacantes de empleo",
    shortName: "CSA",
    url: "https://www.csa.cat/ca/professionals/treballa-amb-nosaltres/ofertes-de-treball/",
    sector: "Público",
    logo: "/partners/csa.png",
  },
  {
    id: "multiopticas",
    name: "Multiópticas — Empleo (ópticos-optometristas)",
    shortName: "Multiópticas",
    url: "https://empleo.multiopticas.com/jobs",
    sector: "Privado",
  },
  {
    id: "gaes",
    name: "GAES (Amplifon) — Empleo de audioprotesistas",
    shortName: "GAES",
    url: "https://careers.amplifon.com/es/sites/CX_1/jobs",
    sector: "Privado",
    logo: "/partners/gaes.svg",
  },
  {
    id: "cigna",
    name: "Cigna Healthcare — Empleo clínico",
    shortName: "Cigna",
    url: "https://cigna.wd5.myworkdayjobs.com/es-MX/cignacareers",
    sector: "Privado",
  },
  {
    id: "mutua_navarra",
    name: "Mutua Navarra — Únete a nuestro equipo",
    shortName: "Mutua Navarra",
    url: "https://www.mutuanavarra.es/unete-a-nuestro-equipo",
    sector: "Concertado",
    logo: "/partners/mutua-navarra.svg",
  },
  {
    id: "corachan",
    name: "Clínica Corachan — Trabaja con nosotros",
    shortName: "Corachan",
    url: "https://www.corachan.com/es/trabaja-con-nosotros_7992",
    sector: "Privado",
  },
  {
    id: "colisee",
    name: "Colisée — Vacantes de empleo",
    shortName: "Colisée",
    url: "https://colisee.es/talento/ofertas/",
    sector: "Privado",
  },
  {
    id: "efisioterapia",
    name: "eFisioterapia — Vacantes de empleo",
    shortName: "eFisioterapia",
    url: "https://www.efisioterapia.net/empleo",
    sector: "Privado",
    logo: "/partners/efisioterapia.png",
  },
  {
    id: "talentsalud",
    name: "TalentSalud — Selección de personal sanitario",
    shortName: "TalentSalud",
    url: "https://talentsalud.teamtailor.com/jobs",
    sector: "Privado",
    logo: "/partners/talentsalud.png",
  },
  {
    id: "endivo",
    name: "Endivo Consulting — Empleo sanitario",
    shortName: "Endivo",
    url: "https://endivoconsulting.teamtailor.com/jobs",
    sector: "Privado",
    logo: "/partners/endivo.svg",
  },
  {
    id: "winid",
    name: "Actual Talent — Empleo sanitario",
    shortName: "Actual Talent",
    url: "https://winid.teamtailor.com/jobs",
    sector: "Privado",
  },
  {
    id: "imed",
    name: "IMED Hospitales",
    shortName: "IMED",
    url: "https://imedhospitales.teamtailor.com/",
    sector: "Privado",
  },
  {
    id: "ilunion",
    name: "Ilunion — Sociosanitario",
    shortName: "Ilunion",
    url: "https://empleo.ilunion.com/",
    sector: "Privado",
  },
  {
    id: "vetpartners",
    name: "VetPartners México",
    shortName: "VetPartners",
    url: "https://equipo.talentovetpartners.com/",
    sector: "Privado",
  },
  {
    id: "impress",
    name: "Impress — Ortodoncia",
    shortName: "Impress",
    url: "https://impress.teamtailor.com/",
    sector: "Privado",
  },
];

export const SOURCE_META = Object.fromEntries(
  JOB_SOURCES.map((source) => [
    source.id,
    { name: source.name, url: source.url, sector: source.sector },
  ]),
) as Record<string, { name: string; url: string; sector: string }>;

/** Fuentes que publican vacantes de muchos empleadores (boletines oficiales, bolsas, agregadores): nunca logotipo. */
const MULTI_EMPLOYER_SOURCES = new Set(["sne", "cgcof", "comb", "codem", "efisioterapia", "boe", "boja", "bocm", "dog", "borm", "boib", "doe", "boc-canarias", "bocyl", "docm", "sespa", "talentsalud", "winid", "endivo"]);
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
