"use client";

import { analyticsGranted } from "@/lib/consent";

/**
 * Eventi di misurazione: GA4/GTM (via dataLayer) solo dopo l'accettazione dei
 * cookie di analisi (opt-in, cookie os_consent) + contatore interno senza
 * cookie (/api/stats, solo conteggi per giorno).
 */

export type TrackEventName =
  | "alert_signup"
  | "alert_confirm"
  | "email_visit"
  | "favorite_add"
  | "search"
  | "share"
  // Ritorno dopo «Candidati» (E15) e utilità dell'offerta (D14): con slug e fonte per sapere quali fonti rendono.
  | "apply_return"
  | "applied_yes"
  | "applied_no"
  | "job_useful"
  | "job_not_useful";

type Params = Record<string, string | number | undefined>;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/** Termine di ricerca senza dati personali (email, numeri lunghi). */
export function safeSearchTerm(raw: string): string | null {
  const term = raw.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 50);
  if (!term || term.includes("@") || /\d[\d\s().+-]{5,}\d/.test(term)) return null;
  return term;
}

export function trackEvent(name: TrackEventName, params: Params = {}) {
  try {
    if (window.location.pathname.startsWith("/admin")) return;
    if (analyticsGranted()) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ event: name, ...params });
    }
  } catch {}
  try {
    const campaign = typeof params.campaign === "string" ? params.campaign : undefined;
    const slug = typeof params.job_slug === "string" ? params.job_slug : undefined;
    const source = typeof params.source === "string" ? params.source.replace(/[^a-zA-Z0-9_.-]+/g, "-").slice(0, 40) : undefined;
    const body = JSON.stringify({
      t: "event",
      e: name,
      p: window.location.pathname,
      c: campaign,
      s: slug,
      pl: source,
    });
    if (typeof navigator.sendBeacon === "function") {
      navigator.sendBeacon("/api/stats", body);
    } else {
      void fetch("/api/stats", { method: "POST", body, keepalive: true });
    }
  } catch {}
}
