"use client";

import { Suspense, useEffect, useRef } from "react";
import Script from "next/script";
import { usePathname, useSearchParams } from "next/navigation";
import { CONSENT_VERSION, analyticsGranted, useConsent } from "@/lib/consent";

/**
 * GA4 measurement ID of medjobs.ng. NO default value: if NEXT_PUBLIC_GA_MEASUREMENT_ID is not set,
 * GA4/GTM is never loaded (and the cookie banner stays hidden).
 * (NEXT_PUBLIC_* is inlined at build time.)
 */
export const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || "GTM-NMHVTX5Z"; // GTM do medjobs.ng (08/12/2026): predefinido, o build no Mac corre sem a variável
/**
 * A Google Tag Manager container ("GTM-XXXX") is also accepted in the same variable: in that case
 * gtm.js is loaded (the container's "Google tag" snippet) and client-side navigation page views are
 * sent as a "virtual_page_view" event in the dataLayer (trigger in GTM).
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

    // The first page view is sent by the script's gtag('config').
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

  // Clicks on apply links (data-apply): GA4 "apply_click" event.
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
 * Google Consent Mode v2 ("basic" mode, opt-in; the tag only loads after acceptance): EVERYTHING denied by
 * default (analytics_storage, ad_storage, ad_user_data, ad_personalization) BEFORE gtag/GTM loads.
 * Only if a valid consent already exists (os_consent cookie with analytics=true) is an "update" to
 * granted sent. Advertising always stays denied.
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
  // Consent Mode "basic": no Google script (gtag.js / gtm.js) is requested before a saved consent
  // with analytics=true exists. The "denied" default stays in the dataLayer
  // (ConsentModeDefaults); rejecting or withdrawing consent never loads the tag.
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
