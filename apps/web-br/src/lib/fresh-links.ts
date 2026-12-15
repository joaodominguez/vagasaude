/**
 * «Novas no site» nas fichas de vaga (diagnóstico de indexação 15/12): o Googlebot quase não
 * visita a home nem /vagas/hoje (quase nenhum pedido em 7 dias), mas visita ~190 URLs por dia,
 * sobretudo fichas antigas. Cada ficha liga a algumas vagas que entraram nas últimas 48 h para o Google as descobrir
 * a partir das páginas que já rastreia.
 *
 * A escolha roda pelo slug da ficha (hash estável): fichas diferentes ligam a vagas novas
 * diferentes, e com ~70 vagas novas cada uma fica ligada a partir de muitas fichas rastreadas.
 * Primeiro até `sameProfession` da mesma profissão, depois o resto do conjunto.
 *
 * Sem imports de runtime para poder ser testado com `node --test`.
 */
type FreshCandidate = { slug: string; profession: string };

function slugHash(value: string) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rotate<T>(items: T[], offset: number) {
  if (items.length === 0) return items;
  const start = offset % items.length;
  return [...items.slice(start), ...items.slice(0, start)];
}

export function pickFreshLinks<T extends FreshCandidate>(
  current: FreshCandidate,
  pool: T[],
  options: { exclude?: Iterable<string>; limit?: number; sameProfession?: number } = {},
): T[] {
  const limit = options.limit ?? 6;
  const sameMax = options.sameProfession ?? 3;
  const skip = new Set(options.exclude ?? []);
  skip.add(current.slug);
  const candidates = pool.filter((job) => !skip.has(job.slug));
  const offset = slugHash(current.slug);
  const same = rotate(
    candidates.filter((job) => job.profession === current.profession),
    offset,
  ).slice(0, sameMax);
  const taken = new Set(same.map((job) => job.slug));
  const rest = rotate(
    candidates.filter((job) => !taken.has(job.slug)),
    offset,
  ).slice(0, limit - same.length);
  return [...same, ...rest];
}
