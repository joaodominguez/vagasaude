"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ANALYTICS_CONFIGURED,
  OPEN_EVENT,
  clearAnalyticsCookies,
  saveConsent,
  useConsent,
} from "@/lib/consent";

/**
 * Banner opt-in (GDPR): compare finche' non c'e' una scelta valida. «Accetta» e
 * «Rifiuta» hanno lo stesso risalto; nessuna casella preselezionata. Il link nel
 * piè di pagina («Impostazioni cookie») lo riapre per cambiare idea.
 */
export function CookieConsent() {
  const { ready, stored } = useConsent();
  const [reopened, setReopened] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  const visible = ANALYTICS_CONFIGURED && ((ready && !stored) || reopened);

  useEffect(() => {
    function onOpen() {
      previousFocus.current = document.activeElement as HTMLElement | null;
      setReopened(true);
    }
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (reopened) dialogRef.current?.focus();
  }, [reopened]);

  // Altura do aviso em --cookie-banner-h: o CSS usa-a para o foco do Tab não ficar tapado (WCAG 2.4.11).
  useEffect(() => {
    const el = dialogRef.current;
    if (!visible || !el) return;
    const root = document.documentElement;
    const update = () => root.style.setProperty("--cookie-banner-h", `${Math.ceil(el.offsetHeight)}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--cookie-banner-h");
    };
  }, [visible]);

  function close() {
    setReopened(false);
    previousFocus.current?.focus?.();
  }

  function decide(analytics: boolean) {
    saveConsent(analytics);
    // Rifiuto o revoca: elimina i cookie di analisi gia' presenti.
    if (!analytics) clearAnalyticsCookies();
    close();
  }

  if (!visible) return null;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="false"
      aria-labelledby="cookie-title"
      aria-describedby="cookie-desc"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape" && stored) close();
      }}
      className="fixed inset-x-0 z-50 p-3 sm:p-4"
      // Por cima da barra de candidatura do telemóvel (quando existe), para não a tapar.
      style={{ bottom: "var(--apply-bar-h, 0px)" }}
    >
      <div className="mx-auto max-w-3xl rounded-2xl border border-border bg-surface-raised p-4 shadow-[var(--shadow)] sm:p-5">
        <h2 id="cookie-title" className="text-base font-extrabold">
          La tua privacy
        </h2>
        <p id="cookie-desc" className="mt-2 text-sm leading-6 text-muted">
          Usiamo cookie tecnici necessari e, solo se accetti, cookie di analisi di Google Analytics per misurare l&apos;uso del sito. Non usiamo cookie pubblicitari. Puoi cambiare la tua scelta in qualsiasi momento da «Impostazioni cookie» nel piè di pagina. Maggiori informazioni nella{" "}
          <Link className="font-bold text-primary underline" href="/cookie">
            cookie policy
          </Link>
          .
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <button
            type="button"
            className="button button-primary"
            onClick={() => decide(true)}
          >
            Accetta
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={() => decide(false)}
          >
            Rifiuta
          </button>
          {reopened && stored ? (
            <button
              type="button"
              className="button button-secondary col-span-2 sm:col-span-1"
              onClick={close}
            >
              Chiudi
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
