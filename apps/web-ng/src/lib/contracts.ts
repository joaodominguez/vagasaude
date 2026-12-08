import { foldText, lightText, parseQuery, stemmedHasAll, stemmedText } from "@/lib/search-text";
/** Normalises contract types into stable filters. */
export const CONTRACT_FILTERS = [
  "Full-time",
  "Part-time",
  "Permanent",
  "Fixed-term",
  "Locum / shifts",
  "Internship",
] as const;

export type ContractFilter = (typeof CONTRACT_FILTERS)[number];

/** Value used when the source does not state the contract type. */
export const CONTRACT_UNKNOWN = "Not specified";

export function contractBucket(contract: string | null | undefined): string {
  const raw = (contract || "").trim();
  if (!raw || raw === CONTRACT_UNKNOWN) return CONTRACT_UNKNOWN;
  const t = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("en");

  if (t.includes("part-time") || t.includes("part time") || t.includes("parttime")) return "Part-time";
  if (t.includes("locum") || t.includes("shift") || t.includes("on call") || t.includes("on-call")) return "Locum / shifts";
  if (t.includes("intern") || t.includes("nysc") || t.includes("trainee") || t.includes("apprentice")) return "Internship";
  if (t.includes("permanent") || t.includes("pensionable") || t.includes("indefinite")) return "Permanent";
  if (
    t.includes("fixed-term") ||
    t.includes("fixed term") ||
    t.includes("temporary") ||
    t.includes("contract") ||
    t.includes("consultancy") ||
    t.includes("short term") ||
    t.includes("short-term") ||
    t.includes("volunteer")
  ) {
    return "Fixed-term";
  }
  if (t.includes("full-time") || t.includes("full time") || t.includes("fulltime")) return "Full-time";
  return CONTRACT_UNKNOWN;
}

export function scoreJobRelevance(
  job: {
    title: string;
    company: string;
    profession: string;
    description?: string;
  },
  query: string,
) {
  const q = parseQuery(query, "en");
  if (!q.folded) return 0;
  const title = foldText(job.title, "en");
  const company = foldText(job.company, "en");
  const profession = foldText(job.profession, "en");
  if (title === q.folded) return 100;
  if (title.startsWith(q.folded)) return 80;
  if (title.includes(q.folded)) return 60;
  if (profession.includes(q.folded)) return 40;
  if (company.includes(q.folded)) return 25;
  const multi = q.stems.length > 1;
  if (multi && stemmedHasAll(stemmedText(job.title, "en"), q)) return 50;
  if (stemmedHasAll(stemmedText(job.title, "en"), q)) return 45;
  if (job.description) {
    if (foldText(job.description, "en").includes(q.folded)) return 15;
    if (multi && stemmedHasAll(lightText(job.description, "en"), q)) return 10;
  }
  return 0;
}
