"use client";

import { useEffect } from "react";

/**
 * Tab opened before a deploy: Next already does a full reload when it requests a new RSC
 * (deploymentId), but a navigation served from the tab's prefetch cache (old payload)
 * asks for chunks the new deploy no longer has. If a script from /_next/static/ fails, reload instead
 * of leaving the page half-working, going to the link clicked a moment ago (or reloading the current one).
 * At most once a minute, so it never loops (e.g. CDN or network down).
 * Renders nothing.
 */
const RECENT_CLICK_MS = 15000;
const GUARD_KEY = "stale-deploy-reload-at";
const GUARD_MS = 60000;

export function StaleDeployReload() {
  useEffect(() => {
    let clickedHref = "";
    let clickedAt = 0;

    function onClick(event: MouseEvent) {
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.origin !== location.origin || anchor.target === "_blank") return;
      clickedHref = anchor.href;
      clickedAt = Date.now();
    }

    function reload() {
      try {
        const last = Number(sessionStorage.getItem(GUARD_KEY) ?? 0);
        if (Date.now() - last < GUARD_MS) return;
        sessionStorage.setItem(GUARD_KEY, String(Date.now()));
      } catch {
        return; // without sessionStorage there is no way to guarantee it does not loop
      }
      if (clickedHref && Date.now() - clickedAt < RECENT_CLICK_MS) {
        location.assign(clickedHref);
      } else {
        location.reload();
      }
    }

    function onError(event: Event) {
      const target = event.target;
      if (!(target instanceof HTMLScriptElement)) return;
      if (!target.src.includes("/_next/static/")) return;
      reload();
    }

    function onRejection(event: PromiseRejectionEvent) {
      const reason = event.reason as { name?: string } | undefined;
      if (reason?.name === "ChunkLoadError") reload();
    }

    document.addEventListener("click", onClick, true);
    window.addEventListener("error", onError, true);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("error", onError, true);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}
