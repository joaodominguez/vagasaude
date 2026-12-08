/**
 * Index consolidation policy.
 *
 * Jobs from low-value sources (e.g. agency duplicates that also appear on aggregators) can be kept
 * out of the index: noindex,follow and left out of the jobs sitemap (and so also out of the
 * Indexing API and IndexNow, which read the sitemap). The set is empty for now; add source ids here
 * once Search Console data shows a source adds nothing.
 */

export const NOINDEX_FOLLOW = { index: false, follow: true } as const;

/** Sources whose jobs do not go into the index. */
export const LOW_VALUE_SOURCES: ReadonlySet<string> = new Set<string>();

export function isLowValueSource(job: { source?: string | null }): boolean {
  return LOW_VALUE_SOURCES.has(job.source ?? "");
}
