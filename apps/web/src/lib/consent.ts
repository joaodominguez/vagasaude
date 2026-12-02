"use client";

import { useMemo, useSyncExternalStore } from "react";

/**
 * Consentimento de cookies (próprio, sem CMP de terceiros).
 * Cookie própria `vs_consent` com { v, t, analytics }.
 * PT (UE, RGPD/ePrivacy): opt-in. Sem escolha guardada, a análise fica negada.
 * Pergunta-se de novo se mudar a versão ou passarem mais de 13 meses.
 */
export const CONSENT_COOKIE = "vs_consent";
export const CONSENT_VERSION = 1;
const CONSENT_MAX_AGE_DAYS = 395; // ~13 meses
const CHANGE_EVENT = "vs-consent-change";
export const OPEN_EVENT = "vs-consent-open";

/** Estado da análise (GA4) quando a pessoa ainda não escolheu. */
export const ANALYTICS_DEFAULT_GRANTED = false;

/** Só há o que consentir se estiver configurada uma ferramenta de análise. */
export const ANALYTICS_CONFIGURED = Boolean(
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? "G-2FTGH5C1GQ",
);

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

/** Resposta atual: escolha guardada ou, sem escolha, o valor por defeito. */
export function analyticsAllowed(): boolean {
  const stored = parse(readRaw());
  return stored ? stored.analytics : ANALYTICS_DEFAULT_GRANTED;
}

/** Atualiza o Consent Mode do Google (publicidade fica sempre negada). */
export function pushConsentUpdate(analytics: boolean) {
  try {
    if (typeof window.gtag === "function") {
      window.gtag("consent", "update", {
        analytics_storage: analytics ? "granted" : "denied",
      });
    }
  } catch {
    // ignorar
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
    // Sem armazenamento: a escolha só vale para esta carga.
  }
  pushConsentUpdate(analytics);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Apaga as cookies de análise do Google (_ga, _ga_*) do domínio e da raiz. */
export function clearAnalyticsCookies() {
  try {
    const names = document.cookie
      .split("; ")
      .map((part) => part.split("=")[0])
      .filter((name) => /^(_ga(_.+)?|_gid|_gat.*)$/.test(name));
    const host = location.hostname;
    const parts = host.split(".");
    const domains = ["", host, `.${host}`];
    if (parts.length > 2) domains.push(`.${parts.slice(-2).join(".")}`);
    for (const name of names) {
      for (const domain of domains) {
        document.cookie = `${name}=; Max-Age=0; Path=/${
          domain ? `; Domain=${domain}` : ""
        }`;
      }
    }
  } catch {
    // ignorar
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

/** `ready` é false até hidratar (evita piscar o banner). */
export function useConsent() {
  const raw = useSyncExternalStore(subscribe, readRaw, () => SERVER_SNAPSHOT);
  return useMemo(() => {
    if (raw === SERVER_SNAPSHOT) {
      return { ready: false, stored: null as StoredConsent | null };
    }
    return { ready: true, stored: parse(raw) };
  }, [raw]);
}
