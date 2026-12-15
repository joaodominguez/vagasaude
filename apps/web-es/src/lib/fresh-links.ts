/**
 * «Nuevas en la web» en las fichas de oferta (diagnóstico de indexación 15/12): Googlebot casi no
 * visita la home ni /empleo/hoy, pero visita cientos de fichas antiguas al día. Cada ficha enlaza
 * a algunas ofertas que entraron en las últimas 48 h para que Google las descubra desde las
 * páginas que ya rastrea.
 *
 * La elección rota según el slug de la ficha (hash estable): fichas distintas enlazan ofertas
 * nuevas distintas. Primero hasta `sameProfession` de la misma profesión, después el resto.
 *
 * Sin imports de runtime para poder probarlo con `node --test`.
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
