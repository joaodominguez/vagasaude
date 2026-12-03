/**
 * L2 (03/12): dati della pagina «Come raccogliamo le offerte». Funzioni pure: le fonti attive di oggi, con il numero
 * di offerte pubblicate, raggruppate per tipo (enti pubblici e portali ufficiali, strutture private e accreditate,
 * agenzie per il lavoro). Niente di inventato: nome e settore vengono da lib/sources.ts, i numeri dal catalogo.
 */

export type MethodSourceMeta = { id: string; name: string; shortName: string; url: string; sector: string };
export type MethodJob = { source?: string | null; company?: string | null };

export type SourceGroupKind = "pubblico" | "privato" | "agenzia";
export type SourceGroup = {
  kind: SourceGroupKind;
  label: string;
  items: Array<{ id: string; name: string; url: string; count: number }>;
  total: number;
};

const AGENCY_RE = /agenzia per il lavoro|randstad|adecco|manpower|gi group|umana|synergie|openjobmetis/i;

const LABELS: Record<SourceGroupKind, string> = {
  pubblico: "Enti pubblici e portali ufficiali",
  privato: "Strutture private e accreditate",
  agenzia: "Agenzie per il lavoro",
};

export function sourceKind(meta: MethodSourceMeta): SourceGroupKind {
  if (AGENCY_RE.test(`${meta.name} ${meta.shortName}`)) return "agenzia";
  return meta.sector === "Pubblico" ? "pubblico" : "privato";
}

/** Fonti con almeno un'offerta oggi, per gruppo e in ordine di numero di offerte. */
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
  const order: SourceGroupKind[] = ["pubblico", "privato", "agenzia"];
  return order
    .map((kind) => groups.get(kind))
    .filter((g): g is SourceGroup => !!g)
    .map((g) => ({ ...g, items: g.items.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)) }));
}
