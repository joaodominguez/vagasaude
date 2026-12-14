/**
 * L2 (04/12): dados da página «Cómo recopilamos las vacantes». Funções puras: as fontes ativas hoje, com o número de vagas publicadas,
 * agrupadas por tipo. Nada inventado: nome e setor vêm de lib/sources.ts (e de EXTRA_SOURCES, as fontes que já
 * recolhemos mas que ainda não estão no cartão de parceiros), os números do catálogo.
 */

export type MethodSourceMeta = { id: string; name: string; shortName: string; url: string; sector: string };
export type MethodJob = { source?: string | null };

export type SourceGroupKind = "publico" | "portal" | "empregador";
export type SourceGroup = {
  kind: SourceGroupKind;
  label: string;
  items: Array<{ id: string; name: string; url: string; count: number }>;
  total: number;
};

/** Colegios profesionales, portales y agencias que publican vacantes de muchos empleadores (no son el empleador). */
const JOB_BOARDS = new Set<string>(["cgcof", "comb", "codem", "efisioterapia", "talentsalud", "winid", "endivo"]);

const LABELS: Record<SourceGroupKind, string> = {
  publico: "Boletines oficiales y servicios públicos de salud",
  portal: "Colegios profesionales, portales y agencias",
  empregador: "Hospitales, clínicas y residencias",
};

/** Fontes recolhidas que não estão em lib/sources.ts (nomes e links confirmados a 04/12/2026). */
export const EXTRA_SOURCES: MethodSourceMeta[] = [
  { id: "cgcof", name: "Consejo General de Colegios Farmacéuticos — Portal de empleo", shortName: "CGCOF", url: "https://www.farmaceuticos.com/farmaceuticos/recursos-farmaceuticos/portal-de-empleo/", sector: "Privado" },
  { id: "comb", name: "Col·legi Oficial de Metges de Barcelona — Borsa de treball", shortName: "COMB", url: "https://www.comb.cat", sector: "Privado" },
  { id: "codem", name: "Colegio Oficial de Enfermería de Madrid — Tablón de empleo", shortName: "CODEM", url: "https://www.codem.es/tablon-de-anuncios-empleo", sector: "Privado" },
  { id: "vitalia", name: "Vitalia Home — Empleo", shortName: "Vitalia", url: "https://www.vitaliahome.es/vitaliaempleo/", sector: "Privado" },
  { id: "ballesol", name: "Ballesol — Empleo", shortName: "Ballesol", url: "https://empleo.ballesol.es/", sector: "Privado" },
  { id: "fresenius", name: "Fresenius Medical Care (NephroCare) — Empleo", shortName: "Fresenius", url: "https://jobs.freseniusmedicalcare.com/", sector: "Privado" },
  { id: "ics", name: "Institut Català de la Salut — Convocatorias de trabajo temporal", shortName: "ICS", url: "https://ics.gencat.cat/ca/lics/treballeu-a-lics/treball-temporal/", sector: "Público" },
  { id: "ascires", name: "Ascires — Empleo", shortName: "Ascires", url: "https://ascires.csod.com/ux/ats/careersite/", sector: "Privado" },
  { id: "sespa", name: "Servicio de Salud del Principado de Asturias (SESPA)", shortName: "SESPA", url: "https://www.astursalud.es/", sector: "Público" },
];

export function sourceKind(meta: MethodSourceMeta): SourceGroupKind {
  if (JOB_BOARDS.has(meta.id)) return "portal";
  if (meta.sector === "Público") return "publico";
  return "empregador";
}

/** Fontes com pelo menos uma vaga hoje, por grupo e por número de vagas. */
export function sourceGroups(jobs: MethodJob[], sources: MethodSourceMeta[]): SourceGroup[] {
  const counts = new Map<string, number>();
  for (const job of jobs) if (job.source) counts.set(job.source, (counts.get(job.source) ?? 0) + 1);
  const all = [...sources, ...EXTRA_SOURCES.filter((extra) => !sources.some((s) => s.id === extra.id))];
  const groups = new Map<SourceGroupKind, SourceGroup>();
  for (const meta of all) {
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
  const order: SourceGroupKind[] = ["publico", "portal", "empregador"];
  return order
    .map((kind) => groups.get(kind))
    .filter((g): g is SourceGroup => !!g)
    .map((g) => ({ ...g, items: g.items.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)) }));
}
