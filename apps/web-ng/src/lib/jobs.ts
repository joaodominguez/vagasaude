export type Job = {
  slug: string;
  title: string;
  company: string;
  district: string;
  city: string;
  sector: "Public" | "Private" | "NGO & International";
  contract: string;
  profession: string;
  publishedLabel: string;
  publishedAt: string;
  expiresAt?: string | null;
  /** Ultima volta in cui lo scraper ha restituito l'offerta (base del validThrough). */
  lastSeenAt?: string | null;
  /** Quando a vaga entrou no site (createdAt): base de «de hoje», dos alertas e do datePosted. */
  firstSeenAt?: string;
  /** Fonte di origine. */
  source?: string;
  /** ID dell'offerta nella fonte (identifier del JobPosting). */
  sourceId?: string;
  description: string;
  requirements: string[];
  responsibilities: string[];
  applicationUrl: string;
  /** Retribuzione indicata nella fonte (se presente). */
  salary?: string | null;
  featured?: boolean;
};

/** Demo jobs (development only; never shown in production). Fictional data. */
export const jobs: Job[] = [
  {
    slug: "staff-nurse-emergency-unit-example-hospital-lagos",
    title: "Staff Nurse, Emergency Unit",
    company: "Example Hospital",
    district: "Lagos",
    city: "Ikeja",
    sector: "Private",
    contract: "Permanent",
    profession: "Nursing & Midwifery",
    publishedLabel: "Today",
    publishedAt: "2026-08-02",
    description:
      "Example job (fictional data): a registered nurse is needed for the Emergency Unit, to provide safe, high-quality patient care.",
    requirements: [
      "Registered Nurse (RN) with a valid NMCN licence.",
      "Experience in emergency or critical care (an advantage).",
      "Willingness to work shifts.",
    ],
    responsibilities: [
      "Provide nursing care to emergency patients.",
      "Monitor patients' clinical condition and record interventions in the patient file.",
    ],
    applicationUrl: "https://example.com/",
    featured: true,
  },
  {
    slug: "medical-officer-example-teaching-hospital-abuja",
    title: "Medical Officer",
    company: "Example Teaching Hospital",
    district: "Federal Capital Territory",
    city: "Abuja",
    sector: "Public",
    contract: "Permanent",
    profession: "Doctors",
    publishedLabel: "Today",
    publishedAt: "2026-08-02",
    description:
      "Example job (fictional data): medical officer post in a federal teaching hospital, with continuity of care across wards and outpatient clinics.",
    requirements: [
      "MBBS or equivalent, full MDCN registration and a valid practising licence.",
      "Completed NYSC (certificate or exemption).",
    ],
    responsibilities: [
      "Manage admitted patients and outpatient clinics.",
      "Work with nursing staff and other clinical teams.",
    ],
    applicationUrl: "https://example.com/",
  },
  {
    slug: "health-programme-officer-example-ngo-maiduguri",
    title: "Health Programme Officer",
    company: "Example NGO",
    district: "Borno",
    city: "Maiduguri",
    sector: "NGO & International",
    contract: "Fixed-term",
    profession: "Public Health & Programmes",
    publishedLabel: "Yesterday",
    publishedAt: "2026-08-01",
    description:
      "Example job (fictional data): a health NGO is looking for a programme officer to support primary health care projects in the north-east.",
    requirements: [
      "Degree in a health-related field.",
      "Experience with health programmes (an advantage).",
    ],
    responsibilities: [
      "Support project implementation and reporting.",
      "Coordinate with health facilities and local partners.",
    ],
    applicationUrl: "https://example.com/",
  },
];

export { districts, professions } from "@/lib/taxonomies";

export function getJob(slug: string) {
  return jobs.find((job) => job.slug === slug);
}
