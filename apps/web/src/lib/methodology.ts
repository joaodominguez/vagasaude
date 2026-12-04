/**
 * L2 (04/12): dados da página «Como recolhemos as vagas». Funções puras: as fontes ativas hoje, com o número de vagas publicadas,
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

/** Portais que reúnem anúncios de muitas entidades (não são o empregador). */
const JOB_BOARDS = new Set<string>(["iefp", "net_empregos", "sapo_emprego", "ordem_enfermeiros"]);

const LABELS: Record<SourceGroupKind, string> = {
  publico: "Portais públicos oficiais e hospitais do SNS",
  portal: "Portais de emprego",
  empregador: "Hospitais, clínicas, IPSS e farmácias",
};

/** Fontes recolhidas que não estão em lib/sources.ts (nomes e links confirmados a 04/12/2026). */
export const EXTRA_SOURCES: MethodSourceMeta[] = [
  { id: "oralmed", name: "Grupo OralMED Saúde", shortName: "OralMED", url: "https://recrutamento.oralmed.pt", sector: "Privado" },
  { id: "diaverum", name: "Diaverum", shortName: "Diaverum", url: "https://careers.diaverum.com", sector: "Privado" },
  { id: "grupo_h_saude", name: "Grupo H Saúde", shortName: "Grupo H Saúde", url: "https://grupohsaude.factorialhr.pt/", sector: "Privado" },
  { id: "cruz_vermelha", name: "Cruz Vermelha Portuguesa", shortName: "Cruz Vermelha", url: "https://www.cruzvermelha.pt/cruz-vermelha-portuguesa/trabalhar-na-cruz-vermelha-portuguesa/", sector: "IPSS" },
  { id: "irmas_hospitaleiras", name: "Irmãs Hospitaleiras", shortName: "Irmãs Hospitaleiras", url: "https://irmashospitaleiras.pt/trabalhe-connosco/", sector: "IPSS" },
  { id: "apdp", name: "APDP — Associação Protectora dos Diabéticos de Portugal", shortName: "APDP", url: "https://apdp.pt/apdp/recrutamento/", sector: "IPSS" },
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
