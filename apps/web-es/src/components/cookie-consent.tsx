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
 * Banner opt-in (RGPD): aparece mientras no haya una elección vigente. «Aceptar» y
 * «Rechazar» tienen el mismo destaque; no hay casillas premarcadas. El enlace del
 * pie de página («Configurar cookies») lo reabre para cambiar de idea.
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
    // Rechazo o retirada: borrar las cookies de analítica ya existentes.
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
          Tu privacidad
        </h2>
        <p id="cookie-desc" className="mt-2 text-sm leading-6 text-muted">
          Usamos cookies técnicas necesarias y, solo si las aceptas, cookies analíticas de Google Analytics y Microsoft Clarity para medir el uso del sitio. No usamos cookies de publicidad. Puedes cambiar tu elección en cualquier momento desde «Configurar cookies» en el pie de página. Más información en la{" "}
          <Link className="font-bold text-primary underline" href="/cookies">
            política de cookies
          </Link>
          .
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <button
            type="button"
            className="button button-primary"
            onClick={() => decide(true)}
          >
            Aceptar
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={() => decide(false)}
          >
            Rechazar
          </button>
          {reopened && stored ? (
            <button
              type="button"
              className="button button-secondary col-span-2 sm:col-span-1"
              onClick={close}
            >
              Cerrar
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
