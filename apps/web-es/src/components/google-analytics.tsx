"use client";

import { Suspense, useEffect, useRef } from "react";
import Script from "next/script";
import { usePathname, useSearchParams } from "next/navigation";
import { CONSENT_VERSION, analyticsGranted, useConsent } from "@/lib/consent";

/**
 * ID de medición GA4 de empleosalud.com.mx (propiedad propia, distinta de PT).
 * SIN valor por defecto: la propiedad la crea el titular y se pasa en el build con
 * NEXT_PUBLIC_GA_MEASUREMENT_ID (NEXT_PUBLIC_* se incrusta al compilar). Sin ID no carga nada.
 */
export const GA_MEASUREMENT_ID =
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || "";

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
        !analyticsGranted()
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
 * Google Consent Mode v2 (modo "básico", opt-in; la etiqueta solo se carga tras aceptar): TODO denegado por
 * defecto (analytics_storage, ad_storage, ad_user_data, ad_personalization)
 * ANTES de cargar gtag. Solo si ya hay un consentimiento vigente (cookie
 * vs_consent v2 con analytics=true) se hace el "update" a granted. La
 * publicidad queda siempre denegada.
 */
export function ConsentModeDefaults() {
  if (!GA_MEASUREMENT_ID) return null;
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',wait_for_update:500});try{var r=/(?:^|; )vs_consent=([^;]*)/.exec(document.cookie),c=r&&JSON.parse(decodeURIComponent(r[1]));if(c&&c.v===${CONSENT_VERSION}&&c.analytics===true&&Date.now()-c.t<395*864e5)gtag('consent','update',{analytics_storage:'granted'})}catch(e){}`,
      }}
    />
  );
}

export function GoogleAnalytics() {
  const { ready, stored } = useConsent();
  // Consent Mode "básico": ningún script de Google (gtag.js / gtm.js) se pide antes de que haya
  // consentimiento guardado con analytics=true. El default "denied" queda en el dataLayer
  // (ConsentModeDefaults); rechazar o retirar el consentimiento nunca carga la etiqueta.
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
