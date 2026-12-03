/**
 * Consolidamento dell'indice (03/12, decisione dell'utente «avança com a a) e b) no IT»).
 *
 * Dati GSC 05/11–02/12: solo /concorsi e /concorsi/<professione> (17 pagine) hanno impressioni
 * (95–194 ciascuna); le 60 landing aggiunte il 20/11 (in scadenza per professione, per tipo,
 * professione × regione, /concorsi-*-2026) hanno 0 impressioni e dal 21/11 anche le pagine
 * principali sono «scansionata ma non indicizzata». Le offerte Randstad (agenzia, stesse offerte su
 * randstad.it e aggregatori): 319 pubblicate, 214 impressioni e 4 clic in 28 giorni.
 *
 *  a) landing secondarie dei concorsi → noindex,follow e fuori da concorsi.xml (restano navigabili);
 *  b) offerte delle fonti di basso valore → noindex,follow e fuori da jobs.xml (quindi anche fuori
 *     da Indexing API e IndexNow, che leggono il sitemap).
 *
 * Misurare il 17/12 (GSC per gruppo di pagine) e, se migliora, riaprire per gradi.
 */

export const NOINDEX_FOLLOW = { index: false, follow: true } as const;

/** b) Fonti le cui offerte non vanno nell'indice (duplicati di agenzia). */
export const LOW_VALUE_SOURCES: ReadonlySet<string> = new Set(["randstad"]);

export function isLowValueSource(job: { source?: string | null }): boolean {
  return LOW_VALUE_SOURCES.has(job.source ?? "");
}
