export type JobSourceMeta = {
  id: string;
  name: string;
  shortName: string;
  url: string;
  sector: "Public" | "Private" | "NGO & International";
  /** What we read from the source (shown on /how-we-collect-jobs). */
  how: string;
  /** "paused": the source blocks automated access today; we do not bypass it, so no jobs are collected from it. */
  status?: "active" | "paused";
  /** Logo in /public/partners (home strip). Only hospitals and public bodies, from their own websites; NGOs,
   * international organisations and job boards show their name (no logo licence). */
  logo?: string;
};

/**
 * Job sources. Every scraper in scrapers-ng/sources/ must have an entry
 * here with the same `id` (the scraper `slug`). robots.txt was re-checked on 08/12/2026 before each source was built.
 */
export const JOB_SOURCES: JobSourceMeta[] = [
  {
    id: "irc",
    status: "paused",
    name: "International Rescue Committee (IRC), Nigeria jobs",
    shortName: "IRC",
    url: "https://careers.rescue.org/",
    sector: "NGO & International",
    how: "Public job-search data of the IRC careers site (Workday), Nigeria locations, health-related roles only.",
  },
  {
    id: "fhi360",
    status: "paused",
    name: "FHI 360, Nigeria jobs",
    shortName: "FHI 360",
    url: "https://fhi.wd1.myworkdayjobs.com/FHI_360_External_Career_Portal",
    sector: "NGO & International",
    how: "Public job-search data of the FHI 360 careers site (Workday), Nigeria locations, health-related roles only.",
  },
  {
    id: "sfh",
    name: "Society for Family Health (SFH), careers",
    shortName: "SFH Nigeria",
    url: "https://sfhnigeria.zohorecruit.com/jobs/Careers",
    sector: "NGO & International",
    how: "The organisation's public careers site (Zoho Recruit): health programme and clinical roles posted in the last 45 days, with the full advert text.",
  },
  {
    id: "eha-clinics",
    name: "EHA Clinics, careers",
    shortName: "EHA Clinics",
    url: "https://erp.eha.ng/jobs",
    sector: "Private",
    how: "The clinic network's public careers pages: doctors, pharmacists, dental and laboratory roles, with the full advert text.",
  },
  {
    id: "oracle-hcm-ng",
    name: "UN agencies and NGOs (IOM, UNFPA, NRC, Save the Children), Nigeria health jobs",
    shortName: "UN and NGO careers",
    url: "https://fa-evlj-saasfaprod1.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/jobs",
    sector: "NGO & International",
    how: "Public job data of each organisation's own careers site (Oracle Recruiting), Nigeria locations, health roles only.",
  },
  {
    id: "chai",
    name: "Clinton Health Access Initiative (CHAI), Nigeria jobs",
    shortName: "CHAI",
    url: "https://careers-chai.icims.com/jobs/search",
    sector: "NGO & International",
    how: "Public job pages listed in the CHAI careers sitemap (iCIMS); only health roles based in Nigeria.",
  },
  {
    id: "jhpiego",
    name: "Jhpiego, Nigeria jobs",
    shortName: "Jhpiego",
    url: "https://jobs-jhpiego.icims.com/jobs/search",
    sector: "NGO & International",
    how: "Public job pages listed in the Jhpiego careers sitemap (iCIMS); only roles based in Nigeria.",
  },
  {
    id: "reliefweb",
    name: "ReliefWeb, health jobs in Nigeria",
    shortName: "ReliefWeb",
    url: "https://reliefweb.int/jobs?advanced-search=%28C175%29_%28T4595%29",
    sector: "NGO & International",
    how: "First page only of the public ReliefWeb job list filtered to Nigeria and the Health theme (their robots.txt does not allow paging).",
  },
  {
    id: "myjobmag",
    name: "MyJobMag, Nigerian job board",
    shortName: "MyJobMag",
    url: "https://www.myjobmag.com/jobs-by-field/medical",
    sector: "Private",
    how: "MyJobMag's public aggregator feed (listed on myjobmag.com/feeds), read every hour. Only health posts with the full advert text are kept, without contact details; you apply on MyJobMag. Posts stay until their closing date or 30 days.",
  },
  {
    id: "fuzu",
    name: "Fuzu, Pan-African job board",
    shortName: "Fuzu",
    url: "https://www.fuzu.com/nigeria/job/medical-health",
    sector: "Private",
    how: "Fuzu's Nigerian Medical & health listings, read twice a day with Fuzu's permission. Only full adverts are kept, without contact details; you apply on Fuzu. Posts leave when Fuzu closes them.",
  },
  {
    id: "jobberman",
    name: "Jobberman, Nigerian job board",
    shortName: "Jobberman",
    url: "https://www.jobberman.com/jobs/healthcare",
    sector: "Private",
    how: "Jobberman's Healthcare and Medical & Pharmaceutical listings, read every 6 hours with Jobberman's written permission and within its robots.txt. Only full health adverts are kept, without contact details; you apply on Jobberman. Posts stay until their closing date.",
  },
  {
    id: "nohil",
    name: "National Orthopaedic Hospital Igbobi, Lagos (NOHIL), vacancies",
    shortName: "NOHIL",
    url: "https://www.nohlagos.gov.ng/vacancy/",
    logo: "/partners/nohil.webp",
    sector: "Public",
    how: "The hospital's public vacancy page.",
  },
  {
    id: "kelina",
    name: "Kelina Hospital, careers",
    shortName: "Kelina Hospital",
    url: "https://www.kelinahospital.com/career/",
    logo: "/partners/kelina.webp",
    sector: "Private",
    how: "The hospital's public careers page (read at no more than one request every 10 seconds, as its robots.txt asks).",
  },
  {
    id: "lily-hospitals",
    name: "Lily Hospitals, careers",
    shortName: "Lily Hospitals",
    url: "https://lilyhospitals.com/careers/",
    logo: "/partners/lily-hospitals.webp",
    sector: "Private",
    how: "The hospital group's public careers page.",
  },
  {
    id: "garki-hospital",
    name: "Garki Hospital Abuja, vacancies",
    shortName: "Garki Hospital",
    url: "https://garkihospital.com/category/vacancies/",
    logo: "/partners/garki-hospital.webp",
    sector: "Private",
    how: "The hospital's public vacancies posts.",
  },
  {
    id: "cedarcrest",
    name: "Cedarcrest Hospitals, find jobs",
    shortName: "Cedarcrest Hospitals",
    url: "https://cedarcresthospitals.com/find-jobs/",
    logo: "/partners/cedarcrest.webp",
    sector: "Private",
    how: "The hospital's public job board page.",
  },
];

/** Sources of recruitment notices (the /recruitment section: aggregated adverts, never JobPostings). */
export const NOTICE_SOURCES: Array<{ id: string; name: string; shortName: string; url: string; logo?: string; how: string }> = [
  {
    id: "fcc-recruitment",
    name: "Federal Character Commission, recruitment notices",
    shortName: "Federal Character Commission",
    url: "https://fcc.gov.ng/recruitment/",
    logo: "/partners/fcc.webp",
    how: "Health-sector adverts of federal bodies published on the commission's public recruitment page. We summarise them and always link to the original advert.",
  },
];

/** Official portals we link to (reference only, not scraped). */
export const REFERENCE_PORTALS: Array<{ name: string; url: string; note: string }> = [
  {
    name: "Federal Civil Service Commission (FCSC) recruitment portal",
    url: "https://recruitment.fedcivilservice.gov.ng/vacancies",
    note: "The official FCSC domain is fedcivilservice.gov.ng. fcsc.gov.ng is not the commission's domain.",
  },
  { name: "National Salaries, Incomes and Wages Commission (NSIWC)", url: "https://nsiwc.gov.ng/information-center/circulars-salary-structures/", note: "Official salary circulars." },
];

export const SOURCE_META = Object.fromEntries(
  JOB_SOURCES.map((source) => [
    source.id,
    { name: source.name, url: source.url, sector: source.sector },
  ]),
) as Record<string, { name: string; url: string; sector: string }>;

/** No employer logos are published (none have a verified licence). Kept for API compatibility. */
export function employerLogo(_job: { source?: string | null; company?: string | null }): { logo: string; url: string } | null {
  return null;
}
