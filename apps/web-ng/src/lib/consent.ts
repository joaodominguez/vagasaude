"use client";

import { useMemo, useSyncExternalStore } from "react";

/**
 * Cookie consent (own implementation, no third-party CMP).
 * Own technical cookie `os_consent` with { v, t, analytics }.
 * Consent is asked again when the version changes or after 13 months
 * (one simple, cautious duration for both accept and decline).
 */
export const CONSENT_COOKIE = "os_consent";
export const CONSENT_VERSION = 2; // v2 (opt-in): everyone sees the banner again
const CONSENT_MAX_AGE_DAYS = 395; // ~13 months
const CHANGE_EVENT = "os-consent-change";
export const OPEN_EVENT = "os-consent-open";

/**
 * There is something to consent to only if an analytics tool is configured
 * (NEXT_PUBLIC_GA_MEASUREMENT_ID; empty by default: nothing loads without an ID and consent).
 */
export const ANALYTICS_CONFIGURED = Boolean(
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || "GTM-NMHVTX5Z", // GTM do medjobs.ng (08/12/2026)
);

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

export type StoredConsent = { v: number; t: number; analytics: boolean };

function readRaw(): string {
  try {
    const match = document.cookie
      .split("; ")
      .find((part) => part.startsWith(`${CONSENT_COOKIE}=`));
    return match ? match.slice(CONSENT_COOKIE.length + 1) : "";
  } catch {
    return "";
  }
}

function parse(raw: string): StoredConsent | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(decodeURIComponent(raw)) as Partial<StoredConsent>;
    if (
      data.v !== CONSENT_VERSION ||
      typeof data.t !== "number" ||
      typeof data.analytics !== "boolean"
    ) {
      return null;
    }
    if (Date.now() - data.t > CONSENT_MAX_AGE_DAYS * 86_400_000) return null;
    return { v: data.v, t: data.t, analytics: data.analytics };
  } catch {
    return null;
  }
}

export function saveConsent(analytics: boolean) {
  const value: StoredConsent = {
    v: CONSENT_VERSION,
    t: Date.now(),
    analytics,
  };
  try {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${CONSENT_COOKIE}=${encodeURIComponent(
      JSON.stringify(value),
    )}; Max-Age=${CONSENT_MAX_AGE_DAYS * 86_400}; Path=/; SameSite=Lax${secure}`;
  } catch {
    // No storage available: the choice only applies to this page load.
  }
  // Consent Mode v2: advertising stays denied, only analytics_storage changes.
  try {
    window.gtag?.("consent", "update", {
      analytics_storage: analytics ? "granted" : "denied",
    });
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Synchronous read of the saved choice (no hook): true only if accepted. */
export function analyticsGranted(): boolean {
  return parse(readRaw())?.analytics === true;
}

/** Deletes analytics (GA4) cookies from the current domain and the root domain. */
export function clearAnalyticsCookies() {
  try {
    const names = document.cookie
      .split("; ")
      .map((part) => part.split("=")[0])
      .filter((name) =>
        /^(_ga(_.+)?|_gid|_gat.*)$/.test(name),
      );
    const host = location.hostname;
    const parts = host.split(".");
    const domains = ["", host, `.${host}`];
    if (parts.length > 2) domains.push(`.${parts.slice(-2).join(".")}`);
    else domains.push(`.${host}`);
    for (const name of names) {
      for (const domain of domains) {
        document.cookie = `${name}=; Max-Age=0; Path=/${
          domain ? `; Domain=${domain}` : ""
        }`;
      }
    }
  } catch {
    // ignore
  }
}

export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

function subscribe(callback: () => void) {
  window.addEventListener(CHANGE_EVENT, callback);
  return () => window.removeEventListener(CHANGE_EVENT, callback);
}

const SERVER_SNAPSHOT = "__server__";

/** `ready` is false until hydration (avoids banner flicker). */
export function useConsent() {
  const raw = useSyncExternalStore(subscribe, readRaw, () => SERVER_SNAPSHOT);
  return useMemo(() => {
    if (raw === SERVER_SNAPSHOT) {
      return { ready: false, stored: null as StoredConsent | null };
    }
    return { ready: true, stored: parse(raw) };
  }, [raw]);
}
