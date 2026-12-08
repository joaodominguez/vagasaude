import type { Job } from "@/lib/jobs";
import { isPublicJob } from "@/lib/job-type";
import demand from "@/data/gsc/offerte-con-impressioni.json";

/** Finestra in cui un concorso pubblico scaduto resta indicizzabile (index,follow, senza JobPosting). */
export const EXPIRED_INDEXABLE_DAYS = 90;

export type ExpiredClosure = { at: number; kind: "deadline" | "gone" };

/**
 * Concorso/avviso del settore pubblico scaduto da <= 90 giorni: la pagina resta 200, index,follow,
 * senza JobPosting (Google lo vuole cosi' per le offerte chiuse), con avviso «scaduto» e bandi aperti
 * simili. Privati/agenzie e scaduti da oltre 90 giorni: comportamento invariato (noindex).
 * `closure` viene dal job-store (expiredClosure): null per avvisi di esito, stati nascosti, ecc.
 */
/**
 * N7.2 (01/12/2026): dei 376 concorsi scaduti indicizzabili solo 87 avevano impressioni su Google in 90 giorni.
 * Restano indicizzabili (avviso «scaduto» + bandi simili) solo quelli con domanda; gli altri tornano noindex come
 * i privati, per non consumare il crawl. Periodo di grazia: nei primi 14 giorni dopo la chiusura resta indicizzabile
 * (una scadenza recente non ha ancora avuto tempo di accumulare impressioni). Lista rigenerata ogni mese.
 */
export const EXPIRED_GRACE_DAYS = 14;
const WITH_DEMAND = new Set<string>(demand.slugs);

export function expiredConcorsoClosure(
  job: Job,
  closure: ExpiredClosure | null | undefined,
  now: number = Date.now(),
): ExpiredClosure | null {
  if (!closure || !isPublicJob(job)) return null;
  const age = now - closure.at;
  if (age > EXPIRED_INDEXABLE_DAYS * 86_400_000) return null;
  if (age > EXPIRED_GRACE_DAYS * 86_400_000 && WITH_DEMAND.size > 0 && !WITH_DEMAND.has(job.slug)) return null;
  return closure;
}

const ROME_DATE = new Intl.DateTimeFormat("it-IT", {
  timeZone: "Europe/Rome",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export function formatClosureDate(at: number): string {
  return ROME_DATE.format(at);
}
