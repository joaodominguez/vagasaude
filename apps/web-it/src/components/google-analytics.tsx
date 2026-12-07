"use client";

import { Suspense, useEffect, useRef } from "react";
import Script from "next/script";
import { usePathname, useSearchParams } from "next/navigation";
import { CONSENT_VERSION, analyticsGranted, useConsent } from "@/lib/consent";

/**
 * ID di misurazione GA4 di offertesanita.it. NESSUN valore predefinito: se
 * NEXT_PUBLIC_GA_MEASUREMENT_ID non è impostata, GA4 non viene caricato.
 * (NEXT_PUBLIC_* viene incorporata nel build.)
 */
// Fallback público (07/12/2026): o build é feito no Mac; sem a variável o banner e o GTM desapareciam.
export const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || "GTM-WMC7NB8Z";
/**
 * Anche un contenitore Google Tag Manager ("GTM-XXXX") è accettato nella stessa
 * variabile: in quel caso si carica gtm.js (snippet "tag Google" del contenitore) e le
 * visualizzazioni di pagina della navigazione client vengono inviate come evento
 * "virtual_page_view" nel dataLayer (trigger in GTM).
 */
const IS_GTM = GA_MEASUREMENT_ID.startsWith("GTM-");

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

    // La prima visualizzazione di pagina è inviata dal gtag('config') dello script.
    if (isFirstLoad.current) {
      isFirstLoad.current = false;
      return;
    }

    if (IS_GTM) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ event: "virtual_page_view", page_path: pagePath(pathname, searchParams) });
      return;
    }
    if (typeof window.gtag !== "function") return;
    window.gtag("config", GA_MEASUREMENT_ID, {
      page_path: pagePath(pathname, searchParams),
    });
  }, [pathname, searchParams]);

  // Clic sui link di candidatura (data-apply): evento GA4 "apply_click".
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
 * Google Consent Mode v2 (modalita' "base", opt-in GDPR; il tag si carica solo dopo l'accettazione): TUTTO negato per
 * impostazione predefinita (analytics_storage, ad_storage, ad_user_data,
 * ad_personalization) PRIMA di caricare gtag/GTM. Solo se esiste gia' un
 * consenso valido (cookie os_consent con analytics=true) si fa l'"update" a
 * granted. La pubblicita' resta sempre negata.
 */
export function ConsentModeDefaults() {
  if (!GA_MEASUREMENT_ID) return null;
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',wait_for_update:500});try{var r=/(?:^|; )os_consent=([^;]*)/.exec(document.cookie),c=r&&JSON.parse(decodeURIComponent(r[1]));if(c&&c.v===${CONSENT_VERSION}&&c.analytics===true&&Date.now()-c.t<395*864e5)gtag('consent','update',{analytics_storage:'granted'})}catch(e){}`,
      }}
    />
  );
}

export function GoogleAnalytics() {
  const { ready, stored } = useConsent();
  // Consent Mode "base": nessuno script Google (gtag.js / gtm.js) viene richiesto prima che esista
  // un consenso salvato con analytics=true. Il default "denied" resta nel dataLayer
  // (ConsentModeDefaults); rifiutare o revocare il consenso non carica mai il tag.
  if (!GA_MEASUREMENT_ID || !ready || stored?.analytics !== true) return null;

  return (
    <>
      <Script
        src={
          IS_GTM
            ? `https://www.googletagmanager.com/gtm.js?id=${GA_MEASUREMENT_ID}`
            : `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`
        }
        strategy="afterInteractive"
      />
      <Script id="ga4-init" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          window.gtag = window.gtag || gtag;
          gtag('js', new Date());
          ${IS_GTM ? "" : `gtag('config', '${GA_MEASUREMENT_ID}', { anonymize_ip: true });`}
        `}
      </Script>
      <Suspense fallback={null}>
        <GoogleAnalyticsTracker />
      </Suspense>
    </>
  );
}
