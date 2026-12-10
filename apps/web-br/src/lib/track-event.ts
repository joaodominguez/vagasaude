"use client";

import { analyticsAllowed } from "@/lib/consent";

/**
 * Eventos de medição: GA4 (exceto se a pessoa tiver recusado a análise)
 * + contador interno sem cookies (/api/stats, só contagens por dia).
 */

export type TrackEventName =
  | "alert_signup"
  | "alert_confirm"
  | "email_visit"
  | "favorite_add"
  | "search"
  | "share"
  // Retorno depois de «Candidatar-se» (E15) e utilidade da vaga (D14): com slug e fonte para saber que fontes rendem.
  | "apply_return"
  | "applied_yes"
  | "applied_no"
  | "job_useful"
  | "job_not_useful"
  // D13: partilha anónima de salário (só a função, nunca o valor).
  | "salary_report";

type Params = Record<string, string | number | undefined>;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/** Termo de pesquisa sem dados pessoais (emails, números longos). */
export function safeSearchTerm(raw: string): string | null {
  const term = raw.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 50);
  if (!term || term.includes("@") || /\d[\d\s().+-]{5,}\d/.test(term)) return null;
  return term;
}

export function trackEvent(name: TrackEventName, params: Params = {}) {
  try {
    if (window.location.pathname.startsWith("/admin")) return;
    if (typeof window.gtag === "function" && analyticsAllowed()) window.gtag("event", name, params);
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
