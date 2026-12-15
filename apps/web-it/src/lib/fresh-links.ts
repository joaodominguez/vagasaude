/**
 * «Nuove sul sito» nelle schede offerta (diagnosi di indicizzazione 15/12): Googlebot quasi non
 * visita la home né /offerte/oggi, ma rivisita ogni giorno molte schede vecchie. Ogni scheda
 * linka alcune offerte entrate di recente, così Google le scopre dalle pagine che già scansiona.
 *
 * La scelta ruota in base allo slug della scheda (hash stabile): schede diverse linkano offerte
 * nuove diverse. Prima fino a `sameProfession` della stessa professione, poi il resto.
 *
 * Nessun import a runtime, per poterlo testare con `node --test`.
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
