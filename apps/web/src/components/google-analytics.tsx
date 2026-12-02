"use client";

import { Suspense, useEffect, useRef } from "react";
import Script from "next/script";
import { usePathname, useSearchParams } from "next/navigation";
import { analyticsAllowed, useConsent } from "@/lib/consent";

export const GA_MEASUREMENT_ID =
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? "G-2FTGH5C1GQ";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function pagePath(pathname: string, searchParams: URLSearchParams) {
  const query = searchParams.toString();
  return query ? `${pathname}?${query}` : pathname;
}

function GoogleAnalyticsTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isFirstLoad = useRef(true);

  useEffect(() => {
    if (!GA_MEASUREMENT_ID || pathname.startsWith("/admin")) return;

    // A page view inicial é enviada pelo gtag('config') do script.
    if (isFirstLoad.current) {
      isFirstLoad.current = false;
      return;
    }

    if (typeof window.gtag !== "function") return;
    window.gtag("config", GA_MEASUREMENT_ID, {
      page_path: pagePath(pathname, searchParams),
    });
  }, [pathname, searchParams]);

  // Cliques em links de candidatura (data-apply): evento GA4 "apply_click".
  useEffect(() => {
    function onClick(event: MouseEvent) {
      const link = (event.target as Element | null)?.closest?.("a[data-apply]");
      if (
        !(link instanceof HTMLAnchorElement) ||
        typeof window.gtag !== "function" ||
        !analyticsAllowed()
      ) {
        return;
      }
      const data = link.dataset;
      window.gtag("event", "apply_click", {
        placement: data.apply,
        job_slug: data.jobSlug,
        company: data.jobCompany,
        profession: data.jobProfession,
        district: data.jobDistrict,
        source: data.jobSource,
        link_domain: link.hostname,
      });
    }
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  return null;
}

/**
 * Google Consent Mode v2 (modo básico: a tag só carrega após aceitar), antes do gtag.js: análise negada por
 * defeito (opt-in). Se já houver escolha guardada a aceitar, atualiza logo.
 * A publicidade fica sempre negada.
 */
export function ConsentModeDefaults() {
  if (!GA_MEASUREMENT_ID) return null;
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',wait_for_update:500});var r=/(?:^|; )vs_consent=([^;]*)/.exec(document.cookie);try{if(r&&JSON.parse(decodeURIComponent(r[1])).analytics===true)gtag('consent','update',{analytics_storage:'granted'})}catch(e){}`,
      }}
    />
  );
}

export function GoogleAnalytics() {
  const { ready, stored } = useConsent();
  // Consent Mode «básico»: nenhum script da Google (gtag.js / gtm.js) é pedido antes de haver
  // consentimento guardado com analytics=true. O default «denied» fica no dataLayer
  // (ConsentModeDefaults); recusar ou retirar o consentimento nunca carrega a tag.
  if (!GA_MEASUREMENT_ID || !ready || stored?.analytics !== true) return null;

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
        strategy="afterInteractive"
      />
      <Script id="ga4-init" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          window.gtag = window.gtag || gtag;
          gtag('js', new Date());
          gtag('config', '${GA_MEASUREMENT_ID}', { anonymize_ip: true });
        `}
      </Script>
      <Suspense fallback={null}>
        <GoogleAnalyticsTracker />
      </Suspense>
    </>
  );
}
