/**
 * Data for the home page sections: entry by professional area ("Which area are you looking for?")
 * and the three routes (public / private / NGO). Everything is computed from the active jobs
 * (only the labels are fixed).
 */
import type { Job } from "@/lib/jobs";
import { categoryPath, isCategoryEligible } from "@/lib/categories";
import { listEmployers, type Employer } from "@/lib/employers";

export type HomeArea = {
  key: string;
  label: string;
  description: string;
  /** Icon (name in profession-icon: the main profession is used). */
  iconProfession: string;
  professions: string[];
  count: number;
  href: string;
};

const AREAS: Array<Omit<HomeArea, "count" | "href">> = [
  {
    key: "doctors",
    label: "Doctors and dentists",
    description: "House officers, medical officers, registrars, consultants and dentists in public, private and NGO facilities.",
    iconProfession: "Doctors",
    professions: ["Doctors", "Dentistry"],
  },
  {
    key: "nursing",
    label: "Nursing and midwifery",
    description: "Nurses and midwives in teaching hospitals, private hospitals, primary care and NGO programmes.",
    iconProfession: "Nursing & Midwifery",
    professions: ["Nursing & Midwifery"],
  },
  {
    key: "pharmacy-lab",
    label: "Pharmacy and laboratory",
    description: "Pharmacists, pharmacy technicians and medical laboratory scientists and technicians.",
    iconProfession: "Pharmacy",
    professions: ["Pharmacy", "Medical Laboratory"],
  },
  {
    key: "allied",
    label: "Imaging and rehabilitation",
    description: "Radiographers, physiotherapists, optometrists and other allied health professionals.",
    iconProfession: "Radiography & Imaging",
    professions: ["Radiography & Imaging", "Physiotherapy & Rehabilitation", "Optometry"],
  },
  {
    key: "community",
    label: "Community and public health",
    description: "CHEWs and community health officers, nutrition, M&E, MEAL and programme roles in health NGOs.",
    iconProfession: "Community Health",
    professions: ["Community Health", "Public Health & Programmes", "Nutrition"],
  },
  {
    key: "admin",
    label: "Mental health and administration",
    description: "Psychologists and counsellors, plus hospital administration and management roles.",
    iconProfession: "Mental Health & Psychology",
    professions: ["Mental Health & Psychology", "Health Administration & Management"],
  },
];

export function listHomeAreas(jobs: Job[]): HomeArea[] {
  const byProfession = new Map<string, number>();
  for (const job of jobs) byProfession.set(job.profession, (byProfession.get(job.profession) ?? 0) + 1);
  return AREAS.map((area) => {
    const ranked = area.professions
      .map((profession) => ({ profession, count: byProfession.get(profession) ?? 0 }))
      .sort((a, b) => b.count - a.count);
    const top = ranked[0].profession;
    const count = ranked.reduce((sum, item) => sum + item.count, 0);
    const href = isCategoryEligible(jobs, top, null)
      ? categoryPath(top, null)
      : `/jobs?profession=${encodeURIComponent(top)}`;
    return { ...area, count, href };
  }).filter((area) => area.count > 0);
}

export type HomePath = { count: number; employers: Employer[] };

/** Three routes: public, private and NGO jobs, with the top employers of each. */
export function homePaths(jobs: Job[]): { publicPath: HomePath; privatePath: HomePath; ngoPath: HomePath } {
  const employers = listEmployers(jobs);
  const bySector = (sector: Job["sector"]): HomePath => {
    const own = employers.filter((employer) => employer.jobs.some((job) => job.sector === sector));
    return { count: jobs.filter((job) => job.sector === sector).length, employers: own.slice(0, 3) };
  };
  return { publicPath: bySector("Public"), privatePath: bySector("Private"), ngoPath: bySector("NGO & International") };
}

/** "Updated 2 h ago", from the most recent time the scrapers saw a job. */
export function freshnessLabel(jobs: Job[], now = Date.now()): string | null {
  let latest = 0;
  for (const job of jobs) {
    const t = Date.parse(job.lastSeenAt || job.publishedAt);
    if (Number.isFinite(t) && t > latest) latest = t;
  }
  if (!latest) return null;
  const minutes = Math.max(0, Math.round((now - latest) / 60_000));
  if (minutes < 60) return "Updated just now";
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Updated ${hours} h ago`;
  const days = Math.round(hours / 24);
  return `Updated ${days} ${days === 1 ? "day" : "days"} ago`;
}
