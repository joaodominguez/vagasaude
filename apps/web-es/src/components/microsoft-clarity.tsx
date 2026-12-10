"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useConsent } from "@/lib/consent";

/**
 * Microsoft Clarity (mapas de cliques e gravações de sessão), 07/12/2026.
 * RGPD/ePrivacy (opt-in): só carrega DEPOIS de a pessoa aceitar as estatísticas, como o GA4.
 * Ao retirar o consentimento: avisa o Clarity (consent false) e apaga os cookies _clck/_clsk.
 * Nunca carrega no /admin. Carrega depois da página (não pesa no LCP).
 */
export const CLARITY_PROJECT_ID =
  process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID ?? "zqus4swas1";

declare global {
  interface Window {
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
  }
}

function loadClarity(id: string) {
  if (window.clarity || document.getElementById("ms-clarity")) return;
  const stub = function (...args: unknown[]) {
    (stub.q = stub.q || []).push(args);
  } as ((...args: unknown[]) => void) & { q?: unknown[] };
  window.clarity = stub;
  const script = document.createElement("script");
  script.id = "ms-clarity";
  script.async = true;
  script.src = `https://www.clarity.ms/tag/${id}`;
  document.head.appendChild(script);
  window.clarity("consent");
}

function clearClarityCookies() {
  try {
    const host = location.hostname;
    const parts = host.split(".");
    const domains = ["", host, `.${host}`];
    if (parts.length > 2) domains.push(`.${parts.slice(-2).join(".")}`);
    for (const name of ["_clck", "_clsk", "CLID", "MUID"]) {
      for (const domain of domains) {
        document.cookie = `${name}=; Max-Age=0; Path=/${domain ? `; Domain=${domain}` : ""}`;
      }
    }
  } catch {
    // ignorar
  }
}

export function MicrosoftClarity() {
  const pathname = usePathname();
  const { ready, stored } = useConsent();
  const allowed = stored?.analytics === true;

  useEffect(() => {
    if (!CLARITY_PROJECT_ID || !ready || pathname.startsWith("/admin")) return;
    if (allowed) {
      const start = () => loadClarity(CLARITY_PROJECT_ID);
      if (document.readyState === "complete") start();
      else window.addEventListener("load", start, { once: true });
      return () => window.removeEventListener("load", start);
    }
    if (window.clarity) window.clarity("consent", false);
    clearClarityCookies();
  }, [ready, allowed, pathname]);

  return null;
}
