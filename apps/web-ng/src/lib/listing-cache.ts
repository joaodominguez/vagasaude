import type { Job } from "@/lib/jobs";
import { lightText, stemmedText, type SearchLang } from "@/lib/search-text";
import { isCategoryEligible } from "@/lib/categories";
import { contractBucket } from "@/lib/contracts";

/**
 * Cache for the searchable list, per data version: the job list is the same array (and the same
 * objects) until the data changes, so a WeakMap is enough: when an ingest arrives, the new list
 * gets a new cache and the old one is released. Results do not change; this only avoids recomputing
 * them on every request (the filter panel is rendered twice per request).
 */
const haystacks = new WeakMap<Job, string>();

/**
 * Text the search looks in (title, employer, profession, description), without accents and reduced
 * to stems (the description only with the plural normalised, see search-text.ts), so that search
 * ignores case, accents and plurals.
 */
export function searchHaystack(job: Job, lang: SearchLang = "en") {
  let value = haystacks.get(job);
  if (value === undefined) {
    value = stemmedText(`${job.title} ${job.company} ${job.profession}`, lang) + lightText(job.description, lang);
    haystacks.set(job, value);
  }
  return value;
}

export type FacetCounts = {
  district: Map<string, number>;
  profession: Map<string, number>;
  sector: Map<string, number>;
  contract: Map<string, number>;
};

const facets = new WeakMap<Job[], FacetCounts>();

function bump(map: Map<string, number>, key: string) {
  map.set(key, (map.get(key) ?? 0) + 1);
}

/** Number of jobs per state, profession, sector and contract type (single pass). */
export function facetCounts(jobs: Job[]): FacetCounts {
  let counts = facets.get(jobs);
  if (!counts) {
    counts = { district: new Map(), profession: new Map(), sector: new Map(), contract: new Map() };
    for (const job of jobs) {
      bump(counts.district, job.district);
      bump(counts.profession, job.profession);
      bump(counts.sector, job.sector);
      bump(counts.contract, contractBucket(job.contract));
    }
    facets.set(jobs, counts);
  }
  return counts;
}

const eligible = new WeakMap<Job[], Map<string, boolean>>();

/** isCategoryEligible cached per data version. */
export function categoryEligibleCached(
  jobs: Job[],
  profession: string | null,
  district: string | null,
) {
  let cache = eligible.get(jobs);
  if (!cache) {
    cache = new Map();
    eligible.set(jobs, cache);
  }
  const key = `${profession ?? ""}|${district ?? ""}`;
  let value = cache.get(key);
  if (value === undefined) {
    value = isCategoryEligible(jobs, profession, district);
    cache.set(key, value);
  }
  return value;
}
