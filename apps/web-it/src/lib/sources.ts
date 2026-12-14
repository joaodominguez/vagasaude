export type JobSourceMeta = {
  id: string;
  name: string;
  shortName: string;
  url: string;
  sector: "Pubblico" | "Privato" | "Accreditato";
  /** Senza logo, la scheda partner mostra il nome. */
  logo?: string;
};

/**
 * Fonti degli annunci. VUOTO per ora: le fonti italiane non sono ancora state
 * decise (vedi docs/it/). Ogni scraper in scrapers-it/sources/ deve avere qui
 * una voce con lo stesso `id`. Non aggiungere loghi senza verificarne la licenza
 * d'uso. Esempio:
 *
 *   { id: "esempio", name: "Esempio - Concorsi ASL", shortName: "Esempio",
 *     url: "https://example.org/", sector: "Pubblico" }
 */
export const JOB_SOURCES: JobSourceMeta[] = [
  // Partner (07/12/2026): feed XML ufficiale dato da Ninacare; logo ufficiale da ninacare.it. Primo della lista
  // per comparire subito nella striscia delle fonti in homepage.
  {
    id: "ninacare",
    name: "Ninacare - Annunci di lavoro socio-sanitari",
    shortName: "Ninacare",
    url: "https://ninacare.it/annunci-di-lavoro?utm_source=offerte_sanita",
    sector: "Privato",
    logo: "/partners/ninacare.svg",
  },
  {
    id: "veneto-concorsi",
    name: "Veneto - Concorsi, Avvisi e Incarichi (Azienda Zero)",
    shortName: "Veneto Concorsi",
    url: "https://aziendazero.concorsieavvisi.it/",
    sector: "Pubblico",
    logo: "/partners/azienda-zero-veneto.png",
  },
  {
    id: "inpa",
    name: "inPA - Portale del Reclutamento",
    shortName: "inPA",
    url: "https://www.inpa.gov.it/bandi-e-avvisi/",
    sector: "Pubblico",
  },
  {
    id: "gu-s4",
    name: "Gazzetta Ufficiale - 4ª Serie Speciale Concorsi ed esami",
    shortName: "Gazzetta Ufficiale",
    url: "https://www.gazzettaufficiale.it/",
    sector: "Pubblico",
    // Logo ufficiale (resources/img/logo.png, pensato per sfondo scuro) su riquadro blu scuro.
    logo: "/partners/gazzetta-ufficiale.svg",
  },
  {
    id: "humanitas",
    name: "Humanitas - Lavora con noi",
    shortName: "Humanitas",
    url: "https://jobs.humanitas.it/",
    sector: "Privato",
    logo: "/partners/humanitas.svg",
  },
  {
    id: "clariane",
    name: "Clariane Italia (Korian) - Carriere",
    shortName: "Clariane",
    url: "https://carriere.clariane.it/",
    sector: "Privato",
    logo: "/partners/clariane.svg",
  },
  {
    id: "anicura",
    name: "AniCura Italia - Lavora con noi",
    shortName: "AniCura",
    url: "https://jobs.anicura.it/",
    sector: "Privato",
    logo: "/partners/anicura.svg",
  },
  {
    id: "cerba",
    name: "Cerba HealthCare Italia - Lavora con noi",
    shortName: "Cerba HealthCare",
    url: "https://cerbahealthcare-career.talent-soft.com/offre-de-emploi/liste-toutes-offres.aspx?LCID=1040",
    sector: "Privato",
    logo: "/partners/cerba.png",
  },
  {
    id: "fresenius",
    name: "NephroCare - Fresenius Medical Care Italia",
    shortName: "NephroCare",
    url: "https://jobs.freseniusmedicalcare.com/it/",
    sector: "Privato",
    logo: "/partners/fresenius.svg",
  },
  {
    id: "affidea",
    name: "Affidea Italia - Lavora con noi",
    shortName: "Affidea",
    url: "https://affideaitaly.recruitee.com/",
    sector: "Privato",
    logo: "/partners/affidea.png",
  },
  {
    id: "maugeri",
    name: "ICS Maugeri - Lavora con noi",
    shortName: "ICS Maugeri",
    url: "https://carriere.icsmaugeri.it/",
    sector: "Privato",
    logo: "/partners/maugeri.svg",
  },
  {
    id: "auxologico",
    name: "Istituto Auxologico Italiano - Lavora con noi",
    shortName: "Auxologico",
    url: "https://www.auxologico.it/lavora-con-noi/posizioni-aperte",
    sector: "Privato",
    logo: "/partners/auxologico.svg",
  },
  {
    id: "fatebenefratelli",
    name: "Fatebenefratelli - Lavora con noi",
    shortName: "Fatebenefratelli",
    url: "https://www.fatebenefratelli.it/lavora-con-noi",
    sector: "Privato",
    logo: "/partners/fatebenefratelli.png",
  },
  {
    id: "bianalisi",
    name: "Bianalisi - Ricerca personale sanitario",
    shortName: "Bianalisi",
    url: "https://bianalisi.it/ricerca-personale-sanitario",
    sector: "Privato",
    logo: "/partners/bianalisi.png",
  },
  {
    id: "ieo",
    name: "IEO - Istituto Europeo di Oncologia",
    shortName: "IEO",
    url: "https://www.ieo.it/it/CHI-SIAMO/Lo-IEO/Lavora-con-noi/",
    sector: "Privato",
    logo: "/partners/ieo.png",
  },
  {
    id: "habilita",
    name: "Habilita - Lavora con noi",
    shortName: "Habilita",
    url: "https://habilita.it/posizioni/",
    sector: "Privato",
    logo: "/partners/habilita.svg",
  },
  {
    id: "ausl-ferrara",
    name: "Azienda USL di Ferrara — Concorsi e avvisi",
    shortName: "AUSL Ferrara",
    url: "https://www.ausl.fe.it/",
    sector: "Pubblico",
  },
  {
    id: "ausl-romagna",
    name: "Azienda USL della Romagna — Concorsi e selezioni",
    shortName: "AUSL Romagna",
    url: "https://www.auslromagna.it/",
    sector: "Pubblico",
  },
  {
    id: "ausl-modena",
    name: "Azienda USL di Modena — Concorsi",
    shortName: "AUSL Modena",
    url: "https://www.ausl.mo.it/",
    sector: "Pubblico",
    logo: "/partners/ausl-modena.png",
  },
  {
    id: "aou-ferrara",
    name: "Azienda Ospedaliero-Universitaria di Ferrara — Bandi di concorso",
    shortName: "AOU Ferrara",
    url: "https://www.ospfe.it/",
    sector: "Pubblico",
  },
  {
    id: "aou-modena",
    name: "Azienda Ospedaliero-Universitaria di Modena — Bandi di concorso e avvisi",
    shortName: "AOU Modena",
    url: "https://www.aou.mo.it/bandi",
    sector: "Pubblico",
  },
  {
    id: "ares-sardegna",
    name: "ARES Sardegna — Bandi di concorso e selezione",
    shortName: "ARES Sardegna",
    url: "https://www.aressardegna.it/albo-pretorio/bandi-di-concorso-e-selezione/",
    sector: "Pubblico",
    logo: "/partners/ares-sardegna.svg",
  },
  {
    id: "estar-toscana",
    name: "ESTAR Toscana — Concorsi e selezioni",
    shortName: "ESTAR Toscana",
    url: "https://www.estar.toscana.it/index.php/concorsi/",
    sector: "Pubblico",
  },
  {
    id: "arcs-fvg",
    name: "ARCS Friuli-Venezia Giulia — Concorsi e avvisi",
    shortName: "ARCS FVG",
    url: "https://arcs.sanita.fvg.it/professionisti-e-fornitori/concorsi-avvisi-incarichi/concorsi-e-avvisi",
    sector: "Pubblico",
    logo: "/partners/arcs-fvg.png",
  },
  {
    id: "asl-roma-1",
    name: "ASL Roma 1 — Concorsi e Avvisi",
    shortName: "ASL Roma 1",
    url: "https://www.aslroma1.it/concorsi-e-avvisi",
    sector: "Pubblico",
    logo: "/partners/asl-roma-1.svg",
  },
  {
    id: "asl-roma-2",
    name: "ASL Roma 2 — Concorsi",
    shortName: "ASL Roma 2",
    url: "https://www.aslroma2.it/external/concorsi/",
    sector: "Pubblico",
    logo: "/partners/asl-roma-2.svg",
  },
  {
    id: "asl-roma-3",
    name: "ASL Roma 3 — Concorsi e Avvisi",
    shortName: "ASL Roma 3",
    url: "https://www.aslroma3.it/concorsi-e-avvisi/",
    sector: "Pubblico",
    logo: "/partners/asl-roma-3.png",
  },
  // Fonti nuove 2026-12-03 (scrapers-it/sources/asl_latina.py e coop_intervieweb.py): senza logo finché non è verificata la licenza.
  {
    id: "asl-latina",
    name: "ASL Latina — Concorsi",
    shortName: "ASL Latina",
    url: "https://www.ausl.latina.it/concorsi",
    sector: "Pubblico",
  },
  // Fonti nuove 2026-12-04 (scrapers-it/sources/trasparenza_at.py): sezione «Amministrazione Trasparente › Bandi di concorso»
  // (art. 19 D.Lgs. 33/2013), solo i fatti dell'atto con citazione della fonte (art. 7). Senza logo.
  {
    id: "at-asufc",
    name: "ASUFC — Amministrazione Trasparente, Bandi di concorso (Azienda sanitaria universitaria Friuli Centrale)",
    shortName: "ASUFC",
    url: "https://asufc.sanita.fvg.it/it/amministrazione_trasparente/trasparenza_ASUFC/index.html",
    sector: "Pubblico",
  },
  {
    id: "at-asfo",
    name: "ASFO — Amministrazione Trasparente, Bandi di concorso (Azienda sanitaria Friuli Occidentale)",
    shortName: "ASFO",
    url: "https://asfo.sanita.fvg.it/it/amministrazione_trasparente/05_bandi_concorso/",
    sector: "Pubblico",
  },
  {
    id: "at-asugi",
    name: "ASUGI — Amministrazione Trasparente, Bandi di concorso (Azienda sanitaria universitaria Giuliano Isontina)",
    shortName: "ASUGI",
    url: "https://asugi.sanita.fvg.it/it/amm_trasp_asugi/",
    sector: "Pubblico",
  },
  {
    id: "at-cro-aviano",
    name: "CRO Aviano — Amministrazione Trasparente, Bandi di concorso (Centro di Riferimento Oncologico di Aviano IRCCS)",
    shortName: "CRO Aviano",
    url: "https://www.cro.sanita.fvg.it/it/amministrazione-trasparente/05_bandi_concorso/",
    sector: "Pubblico",
  },
  {
    id: "at-burlo",
    name: "Burlo Garofolo — Amministrazione Trasparente, Bandi di concorso (IRCCS materno infantile Burlo Garofolo)",
    shortName: "Burlo Garofolo",
    url: "https://www.burlo.trieste.it/content/bandi-concorso",
    sector: "Pubblico",
  },
  {
    id: "at-asp-agrigento",
    name: "ASP Agrigento — Amministrazione Trasparente, Bandi di concorso (Azienda Sanitaria Provinciale di Agrigento)",
    shortName: "ASP Agrigento",
    url: "https://trasparenza.aspag.it/openweb/pratiche/registri.php?sezione=concorsi",
    sector: "Pubblico",
  },
  {
    id: "at-asp-trapani",
    name: "ASP Trapani — Amministrazione Trasparente, Bandi di concorso (Azienda Sanitaria Provinciale di Trapani)",
    shortName: "ASP Trapani",
    url: "https://servizi.asptrapani.it/openweb/pratiche/registri.php?sezione=concorsi",
    sector: "Pubblico",
  },
  {
    id: "at-asp-caltanissetta",
    name: "ASP Caltanissetta — Amministrazione Trasparente, Bandi di concorso (Azienda Sanitaria Provinciale di Caltanissetta)",
    shortName: "ASP Caltanissetta",
    url: "https://www.asp.cl.it/it/amministrazione-trasparente/bandi-di-concorso",
    sector: "Pubblico",
  },
  {
    id: "at-asp-palermo",
    name: "ASP Palermo — Amministrazione Trasparente, Bandi di concorso (Azienda Sanitaria Provinciale di Palermo)",
    shortName: "ASP Palermo",
    url: "https://www.asppalermo.org/trasparenza/bandi-di-concorso/",
    sector: "Pubblico",
  },
  {
    id: "sacra-famiglia",
    name: "Fondazione Sacra Famiglia — Lavora con noi",
    shortName: "Sacra Famiglia",
    url: "https://zinrec.intervieweb.it/sacrafamiglia/it/career",
    sector: "Accreditato",
  },
  {
    id: "cadiai",
    name: "CADIAI Cooperativa Sociale — Lavora con noi",
    shortName: "CADIAI",
    url: "https://zinrec.intervieweb.it/cadiai/it/career",
    sector: "Privato",
  },
  {
    id: "coopselios",
    name: "Coopselios Cooperativa Sociale — Lavora con noi",
    shortName: "Coopselios",
    url: "https://coopselios.intervieweb.it/app.php?module=career&lang=it",
    sector: "Privato",
  },
  {
    id: "asl-roma-5",
    name: "ASL Roma 5 — Bandi di concorso",
    shortName: "ASL Roma 5",
    url: "https://www.aslroma5.it/amministrazione-trasparente/concorsi-e-selezioni/",
    sector: "Pubblico",
    logo: "/partners/asl-roma-5.svg",
  },
  {
    id: "asl-napoli-3-sud",
    name: "ASL Napoli 3 Sud — Concorsi",
    shortName: "ASL Napoli 3 Sud",
    url: "https://www.aslnapoli3sud.it/concorsi",
    sector: "Pubblico",
    logo: "/partners/asl-napoli-3-sud.png",
  },
  {
    id: "aorn-colli",
    name: "AORN Ospedali dei Colli — Concorsi",
    shortName: "AORN dei Colli",
    url: "https://www.ospedalideicolli.it/concorsi",
    sector: "Pubblico",
    logo: "/partners/aorn-colli.png",
  },
  {
    id: "randstad",
    name: "Randstad Healthcare (agenzia per il lavoro)",
    shortName: "Randstad Healthcare",
    url: "https://www.randstad.it/offerte-lavoro/",
    sector: "Privato",
    logo: "/partners/randstad.svg",
  },
  {
    id: "gvm",
    name: "GVM Care & Research",
    shortName: "GVM",
    url: "https://jobgvm.intervieweb.it/app.php?module=career",
    sector: "Privato",
    logo: "/partners/gvm.png",
  },
  {
    id: "kos-group",
    name: "Gruppo KOS (Anni Azzurri, Santo Stefano) — Posizioni aperte",
    shortName: "Gruppo KOS",
    url: "https://kosgroup.com/it/lavorare-in-kos/posizioni-aperte",
    sector: "Privato",
    logo: "/partners/kos-group.svg",
  },
  {
    id: "mater-olbia",
    name: "Mater Olbia Hospital — Lavora con noi",
    shortName: "Mater Olbia",
    url: "https://materolbia.com/lavora-con-noi/",
    sector: "Privato",
    logo: "/partners/mater-olbia.png",
  },
  {
    id: "casa-sollievo",
    name: "Casa Sollievo della Sofferenza — Posizioni aperte",
    shortName: "Casa Sollievo",
    url: "https://www.operapadrepio.it/it/posizioni-aperte",
    sector: "Privato",
    logo: "/partners/casa-sollievo.png",
  },
  {
    id: "israelitico",
    name: "Ospedale Israelitico — Lavora con noi",
    shortName: "Ospedale Israelitico",
    url: "https://ospedaleisraelitico.it/lavora-con-noi/",
    sector: "Privato",
    logo: "/partners/israelitico.svg",
  },
  {
    id: "cazampa",
    name: "Ca' Zampa — Lavora con noi",
    shortName: "Ca' Zampa",
    url: "https://www.cazampa.it/lavora-con-noi/",
    sector: "Privato",
    logo: "/partners/cazampa.png",
  },
  {
    id: "sospiro",
    name: "Fondazione Sospiro — Lavora con noi",
    shortName: "Fondazione Sospiro",
    url: "https://www.fondazionesospiro.it/lavora-con-noi/",
    sector: "Privato",
    logo: "/partners/sospiro.png",
  },
  {
    id: "apoteca-natura",
    name: "Apoteca Natura — Offerte di lavoro",
    shortName: "Apoteca Natura",
    url: "https://job.apotecanatura.it/offerte",
    sector: "Privato",
    logo: "/partners/apoteca-natura.png",
  },
  {
    id: "sereni-orizzonti",
    name: "Sereni Orizzonti — Posizioni aperte",
    shortName: "Sereni Orizzonti",
    url: "https://sereniorizzonti.it/it/posizioni-aperte/",
    sector: "Privato",
  },
  {
    id: "synlab",
    name: "Synlab Italia",
    shortName: "Synlab",
    url: "https://inrecruiting.intervieweb.it/app.php?module=career&LAC=synlabitalia",
    sector: "Privato",
    logo: "/partners/synlab.png",
  },
  {
    id: "gemelli",
    name: "Fondazione Policlinico Universitario A. Gemelli IRCCS",
    shortName: "Gemelli",
    url: "https://policlinicogemelli.intervieweb.it/app.php?module=career",
    sector: "Accreditato",
    logo: "/partners/gemelli.png",
  },
];

export const SOURCE_META = Object.fromEntries(
  JOB_SOURCES.map((source) => [
    source.id,
    { name: source.name, url: source.url, sector: source.sector },
  ]),
) as Record<string, { name: string; url: string; sector: string }>;

/** Fonti che pubblicano offerte di molti datori di lavoro (gazzette, portali, agenzie): mai logo. */
const MULTI_EMPLOYER_SOURCES = new Set(["inpa", "gu-s4", "veneto-concorsi", "ares-sardegna", "estar-toscana", "kos-group", "randstad"]);
const ANONYMOUS_COMPANY_RE = /anonim|riservat|confidenziale|offerta tramite/i;

function compactName(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Logo del datore di lavoro per il JobPosting (hiringOrganization.logo, sameAs): solo quando la fonte E'
 * il datore di lavoro dell'offerta (fonte «Humanitas» e azienda «Humanitas»). Le fonti che sono
 * gazzette, portali o agenzie pubblicano offerte di molte aziende: li' nessun logo.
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
