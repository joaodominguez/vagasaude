import { isConcursoJob } from "@/lib/concursos";
import { isIndexableJob } from "@/lib/indexable";
import type { Job } from "@/lib/jobs";

/**
 * J6 fase 1 (03/12, pedido do utilizador «sim, avança com a fase 1 no BR»): a mesma vaga (mesmo título e empresa)
 * repetida em várias cidades — Hapvida «Recepcionista hospitalar» ×88, DaVita ×73… — enche o índice de páginas quase
 * iguais num domínio novo com pouco rastreio. Por grupo fica indexável só uma: a da cidade com mais vagas no catálogo
 * (aproximação a «maior cidade»); empate → a vista há mais tempo, depois o slug. As outras continuam no site, com
 * noindex,follow, e saem do jobs.xml (e, por arrasto, da Indexing API). Só conta vagas que já seriam indexáveis.
 */

type DupJob = Pick<Job, "slug" | "title" | "company" | "city" | "profession"> &
  Partial<Pick<Job, "publishedAt" | "firstSeenAt" | "source">>;

export function duplicateKey(job: Pick<Job, "title" | "company">): string {
  const norm = (text: string) =>
    (text || "")
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  return `${norm(job.title)}|${norm(job.company)}`;
}

/** Slugs das cópias (não principais) dentro do catálogo dado. Função pura. */
export function computeDuplicateSlugs(jobs: DupJob[], now: number = Date.now()): Set<string> {
  const candidates = jobs.filter(
    (job) => !isConcursoJob(job as Job) && isIndexableJob({ ...job, publishedAt: job.publishedAt ?? null }, now),
  );
  const cityCount = new Map<string, number>();
  for (const job of candidates) cityCount.set(job.city, (cityCount.get(job.city) ?? 0) + 1);
  const groups = new Map<string, DupJob[]>();
  for (const job of candidates) {
    const key = duplicateKey(job);
    const list = groups.get(key);
    if (list) list.push(job);
    else groups.set(key, [job]);
  }
  const out = new Set<string>();
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const seen = (job: DupJob) => Date.parse(job.firstSeenAt ?? job.publishedAt ?? "") || Number.MAX_SAFE_INTEGER;
    const sorted = [...list].sort(
      (a, b) =>
        (cityCount.get(b.city) ?? 0) - (cityCount.get(a.city) ?? 0) || seen(a) - seen(b) || a.slug.localeCompare(b.slug),
    );
    for (const job of sorted.slice(1)) out.add(job.slug);
  }
  return out;
}

const cache = new WeakMap<object, Set<string>>();

/** Mesmo resultado para o mesmo array do catálogo (getJobs devolve o mesmo objeto enquanto não muda). */
export function duplicateSlugs(jobs: DupJob[]): Set<string> {
  let hit = cache.get(jobs);
  if (!hit) {
    hit = computeDuplicateSlugs(jobs);
    cache.set(jobs, hit);
  }
  return hit;
}
