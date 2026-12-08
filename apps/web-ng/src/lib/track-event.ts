"use client";

import { analyticsGranted } from "@/lib/consent";

/**
 * Measurement events: GA4/GTM (via dataLayer) only after the analytics cookies have been
 * accepted (opt-in, os_consent cookie) + an internal cookieless counter
 * (/api/stats, daily counts only).
 */

export type TrackEventName =
  | "alert_signup"
  | "alert_confirm"
  | "email_visit"
  | "favorite_add"
  | "search"
  | "share"
  // Return after "Apply" and job usefulness: with slug and source to know which sources perform.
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
