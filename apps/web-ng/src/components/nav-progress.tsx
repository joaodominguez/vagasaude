"use client";

import { useEffect, useRef } from "react";

/**
 * Thin progress bar at the top during navigation (App Router).
 * - Starts on click (capture) on internal links, or when submitting a form / choosing a
 *   suggestion (role="option"), which is what triggers router.push on this site.
 * - Ends when Next commits the new page (history.pushState/replaceState with a different URL),
 *   on back/forward, or as a safety net after a while (navigation cancelled or failed).
 * - Decorative: aria-hidden, no focus, no announcements. Colour = var(--primary) (changes with the theme).
 */
const SAFETY_LINK_MS = 10000;
const SAFETY_OTHER_MS = 4000;

export function NavProgress() {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;

    let active = false;
    let startHref = "";
    let safety: number | undefined;
    let reset: number | undefined;
    const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

    function clearTimers() {
      window.clearTimeout(safety);
      window.clearTimeout(reset);
    }

    function start(safetyMs: number) {
      if (!bar) return;
      clearTimers();
      active = true;
      startHref = location.href;
      bar.style.transition = "none";
      bar.style.opacity = "1";
      bar.style.transform = reduce() ? "scaleX(1)" : "scaleX(0.02)";
      void bar.offsetWidth; // force a reflow so the animation starts from zero
      if (!reduce()) {
        // Advances quickly then slows down; never reaches 100% on its own.
        bar.style.transition = "transform 10s cubic-bezier(0.08, 0.7, 0.1, 1)";
        bar.style.transform = "scaleX(0.92)";
      }
      safety = window.setTimeout(finish, safetyMs);
    }

    function finish() {
      if (!bar || !active) return;
      active = false;
      window.clearTimeout(safety);
      const rm = reduce();
      bar.style.transition = rm
        ? "opacity 150ms linear"
        : "transform 180ms ease-out, opacity 250ms ease-out 150ms";
      bar.style.transform = "scaleX(1)";
      bar.style.opacity = "0";
      reset = window.setTimeout(() => {
        if (!bar || active) return;
        bar.style.transition = "none";
        bar.style.transform = "scaleX(0)";
      }, 450);
    }

    function onNavigated() {
      if (active && location.href !== startHref) finish();
    }

    function internalTarget(el: Element | null): URL | null {
      const a = el?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a) return null;
      if (a.hasAttribute("download")) return null;
      const target = a.getAttribute("target");
      if (target && target !== "_self") return null;
      let url: URL;
      try {
        url = new URL(a.href, location.href);
      } catch {
        return null;
      }
      if (url.protocol !== "http:" && url.protocol !== "https:") return null;
      if (url.origin !== location.origin) return null;
      // Same page (including anchors): nothing to load.
      if (url.pathname === location.pathname && url.search === location.search) return null;
      return url;
    }

    function onClick(e: MouseEvent) {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const el = e.target instanceof Element ? e.target : null;
      if (internalTarget(el)) return start(SAFETY_LINK_MS);
      // Search suggestions: they call router.push without being an <a>.
      if (el?.closest('[role="option"]')) start(SAFETY_OTHER_MS);
    }

    function onSubmit(e: SubmitEvent) {
      const form = e.target as HTMLFormElement | null;
      if (form?.target && form.target !== "_self") return;
      start(SAFETY_OTHER_MS);
    }

    const hist = window.history;
    const origPush = hist.pushState;
    const origReplace = hist.replaceState;
    hist.pushState = function (...args) {
      const r = origPush.apply(this, args);
      onNavigated();
      return r;
    };
    hist.replaceState = function (...args) {
      const r = origReplace.apply(this, args);
      onNavigated();
      return r;
    };
    const onPop = () => finish();
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) finish();
    };

    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    window.addEventListener("popstate", onPop);
    window.addEventListener("pageshow", onShow);
    return () => {
      clearTimers();
      hist.pushState = origPush;
      hist.replaceState = origReplace;
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("pageshow", onShow);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      ref={barRef}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        height: 3,
        zIndex: 2147483000,
        pointerEvents: "none",
        background: "var(--primary)",
        transformOrigin: "0 50%",
        transform: "scaleX(0)",
        opacity: 0,
      }}
    />
  );
}
