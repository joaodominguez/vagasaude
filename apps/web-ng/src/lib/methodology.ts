/**
 * Data for the "How we collect jobs" page. Pure functions: today's active sources, with the number of
 * published jobs, grouped by type (public bodies and official portals, private employers and
 * hospitals, NGOs and international organisations, recruitment agencies). Nothing is invented: name and
 * sector come from lib/sources.ts, the numbers from the catalogue.
 */

export type MethodSourceMeta = { id: string; name: string; shortName: string; url: string; sector: string };
export type MethodJob = { source?: string | null; company?: string | null };

export type SourceGroupKind = "public" | "private" | "ngo" | "agency" | "board";
export type SourceGroup = {
  kind: SourceGroupKind;
  label: string;
  items: Array<{ id: string; name: string; url: string; count: number }>;
  total: number;
};

const BOARD_RE = /\bjob board\b/i;
const AGENCY_RE = /recruitment\s+(?:agency|firm|consult)|staffing|talent\s+(?:acquisition|solutions)|headhunt/i;

const LABELS: Record<SourceGroupKind, string> = {
  public: "Public bodies and official portals",
  private: "Private hospitals and employers",
  ngo: "NGOs and international organisations",
  agency: "Recruitment agencies",
  board: "Job boards (full adverts, from public feeds or with the board\u2019s permission)",
};

export function sourceKind(meta: MethodSourceMeta): SourceGroupKind {
  if (BOARD_RE.test(`${meta.name} ${meta.shortName}`)) return "board";
  if (AGENCY_RE.test(`${meta.name} ${meta.shortName}`)) return "agency";
  if (meta.sector === "Public") return "public";
  return meta.sector === "NGO & International" || meta.sector === "ngo" ? "ngo" : "private";
}

/** Sources with at least one job today, by group and in order of number of jobs. */
export function sourceGroups(jobs: MethodJob[], sources: MethodSourceMeta[]): SourceGroup[] {
  const counts = new Map<string, number>();
  for (const job of jobs) if (job.source) counts.set(job.source, (counts.get(job.source) ?? 0) + 1);
  const groups = new Map<SourceGroupKind, SourceGroup>();
  for (const meta of sources) {
    const count = counts.get(meta.id) ?? 0;
    if (count === 0) continue;
    const kind = sourceKind(meta);
    let group = groups.get(kind);
    if (!group) {
      group = { kind, label: LABELS[kind], items: [], total: 0 };
      groups.set(kind, group);
    }
    group.items.push({ id: meta.id, name: meta.name, url: meta.url, count });
    group.total += count;
  }
  const order: SourceGroupKind[] = ["public", "private", "ngo", "agency", "board"];
  return order
    .map((kind) => groups.get(kind))
    .filter((g): g is SourceGroup => !!g)
    .map((g) => ({ ...g, items: g.items.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "en")) }));
}
