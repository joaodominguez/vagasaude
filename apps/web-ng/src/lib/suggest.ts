import type { Job } from "@/lib/jobs";
import { districts, professions } from "@/lib/taxonomies";
import { stateShort } from "@/lib/locative";

export type SuggestItem = {
  label: string;
  value: string;
  kind: "profession" | "district" | "role" | "company";
  /** If present, navigates directly (e.g. a category landing page). */
  href?: string;
  hint?: string;
};

const ROLE_SEEDS = [
  "Staff nurse",
  "Registered nurse",
  "Nursing officer",
  "Theatre nurse",
  "Intensive care nurse",
  "Midwife",
  "Medical officer",
  "House officer",
  "Resident doctor",
  "Consultant physician",
  "Consultant paediatrician",
  "Dentist",
  "Physiotherapist",
  "Radiographer",
  "Medical laboratory scientist",
  "Laboratory technician",
  "Pharmacist",
  "Pharmacy technician",
  "Community health extension worker",
  "Community health officer",
  "Public health officer",
  "Monitoring and evaluation officer",
  "Nutritionist",
  "Clinical psychologist",
  "Optometrist",
  "Hospital administrator",
];

function normalize(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("en")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreMatch(label: string, query: string) {
  const n = normalize(label);
  const q = normalize(query);
  if (!q) return 0;
  if (n === q) return 100;
  if (n.startsWith(q)) return 80;
  const idx = n.indexOf(q);
  if (idx >= 0) return 60 - Math.min(idx, 20);
  // word-by-word match
  const words = q.split(" ").filter(Boolean);
  if (words.length > 1 && words.every((w) => n.includes(w))) return 50;
  return 0;
}

/** Suggestions built from the current jobs and the taxonomies. */
export function buildSuggestions(
  jobs: Job[],
  query: string,
  limit = 8,
): SuggestItem[] {
  const q = query.trim();
  const seen = new Set<string>();
  const scored: Array<{ item: SuggestItem; score: number }> = [];

  const consider = (item: SuggestItem, boost = 0) => {
    const key = `${item.kind}:${normalize(item.value)}`;
    if (seen.has(key)) return;
    let score = q
      ? Math.max(scoreMatch(item.label, q), scoreMatch(item.value, q))
      : item.kind === "profession"
        ? 40
        : item.kind === "role"
          ? 30
          : 20;
    if (q && score <= 0) return;
    // Prefer taxonomies and short seeds over long job titles.
    score += boost;
    if (item.label.length <= 28) score += 4;
    else if (item.label.length > 48) score -= 8;
    seen.add(key);
    scored.push({ item, score });
  };

  for (const profession of professions) {
    consider(
      {
        label: profession,
        value: profession,
        kind: "profession",
        hint: "Profession",
        href: `/jobs?profession=${encodeURIComponent(profession)}`,
      },
      12,
    );
  }

  for (const district of districts) {
    consider(
      {
        label: stateShort(district),
        value: district,
        kind: "district",
        hint: "State",
        href: `/jobs?state=${encodeURIComponent(district)}`,
      },
      8,
    );
  }

  for (const role of ROLE_SEEDS) {
    consider(
      {
        label: role,
        value: role,
        kind: "role",
        hint: "Role",
        href: `/jobs?q=${encodeURIComponent(role)}`,
      },
      10,
    );
  }

  // Frequent terms in the published titles.
  const titleCounts = new Map<string, number>();
  const companies = new Map<string, number>();
  for (const job of jobs) {
    companies.set(job.company, (companies.get(job.company) || 0) + 1);
    // first 6 words of the title as a "role"
    const short = job.title
      .replace(/[\u200b\u200c\u200d\ufeff]/g, "")
      .replace(/\s*[|–—-]\s*/g, " ")
      .replace(/\s*\(.*?\)\s*/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .split(" ")
      .slice(0, 6)
      .join(" ");
    if (short.length >= 8 && short.length <= 48) {
      titleCounts.set(short, (titleCounts.get(short) || 0) + 1);
    }
  }

  for (const [label, count] of titleCounts) {
    // Skip generic advert phrases in the empty autocomplete.
    const n = normalize(label);
    if (
      n.startsWith("job vacancy") ||
      n.startsWith("vacancy") ||
      n.startsWith("recruitment") ||
      n.startsWith("call for")
    ) {
      if (!q || q.length < 4) continue;
    }
    if (count < 2 && q.length < 3) continue;
    consider({
      label,
      value: label,
      kind: "role",
      hint: "Role",
      href: `/jobs?q=${encodeURIComponent(label)}`,
    });
  }

  for (const [company, count] of companies) {
    if (count < 2 && !q) continue;
    consider({
      label: company,
      value: company,
      kind: "company",
      hint: "Employer",
      href: `/jobs?q=${encodeURIComponent(company)}`,
    });
  }

  scored.sort((a, b) => b.score - a.score || a.item.label.localeCompare(b.item.label, "en"));

  // Without a query: professions and some roles, not states/employers.
  if (!q) {
    return scored
      .filter((s) => s.item.kind === "profession" || s.item.kind === "role")
      .slice(0, limit)
      .map((s) => s.item);
  }

  return scored.slice(0, limit).map((s) => s.item);
}
