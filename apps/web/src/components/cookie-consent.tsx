"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ANALYTICS_CONFIGURED,
  ANALYTICS_DEFAULT_GRANTED,
  OPEN_EVENT,
  clearAnalyticsCookies,
  saveConsent,
  useConsent,
} from "@/lib/consent";

export function CookieConsent() {
  const { ready, stored } = useConsent();
  const [reopened, setReopened] = useState(false);
  const [configuring, setConfiguring] = useState(false);
  const [choice, setChoice] = useState<boolean | null>(null);
  const analyticsChoice =
    choice ?? stored?.analytics ?? ANALYTICS_DEFAULT_GRANTED;
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  // Banner automático enquanto não houver escolha guardada; depois só pelo rodapé.
  const visible = ANALYTICS_CONFIGURED && (reopened || (ready && !stored));

  useEffect(() => {
    function onOpen() {
      previousFocus.current = document.activeElement as HTMLElement | null;
      setChoice(null);
      setConfiguring(true);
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
    setConfiguring(false);
    setChoice(null);
    previousFocus.current?.focus?.();
  }

  function decide(analytics: boolean) {
    saveConsent(analytics);
    if (!analytics) {
      // Retirada ou recusa: apagar as cookies do Google já existentes.
      clearAnalyticsCookies();
      window.setTimeout(clearAnalyticsCookies, 1000);
    }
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
        if (event.key === "Escape" && reopened) close();
      }}
      className="fixed inset-x-0 z-50 p-2 sm:p-4"
      // Por cima da barra «Candidatar» do telemóvel (quando existe), para não a tapar.
      style={{ bottom: "var(--apply-bar-h, 0px)" }}
    >
      <div className="mx-auto max-h-[85vh] max-w-3xl overflow-y-auto rounded-2xl border border-border bg-surface-raised p-4 shadow-[var(--shadow)] sm:p-5">
        <h2 id="cookie-title" className="text-base font-extrabold">
          A tua privacidade
        </h2>
        <p id="cookie-desc" className="mt-2 text-sm leading-6 text-muted">
          Usamos armazenamento técnico necessário e, só se aceitares, cookies de
          análise (Google Analytics e Microsoft Clarity) para medir e melhorar o serviço. Podes
          recusar sem perder nenhuma funcionalidade e mudar de ideias quando
          quiseres. Mais informação na{" "}
          <Link className="font-bold text-primary underline" href="/privacidade#cookies">
            política de privacidade e cookies
          </Link>
          .
        </p>

        {configuring ? (
          <div className="mt-4 grid gap-3 text-sm">
            <div className="flex items-start justify-between gap-4 rounded-xl border border-border p-3">
              <div>
                <p className="font-bold">Técnicas necessárias</p>
                <p className="mt-1 text-muted">
                  Guardam a tua escolha de cookies, o tema e os favoritos. Não
                  se podem desativar.
                </p>
              </div>
              <input
                type="checkbox"
                checked
                disabled
                aria-label="Cookies técnicas necessárias (sempre ativas)"
                className="mt-1 h-5 w-5 accent-[var(--primary)]"
              />
            </div>
            <label
              htmlFor="cookie-analytics"
              className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-border p-3"
            >
              <span>
                <span className="block font-bold">Análise</span>
                <span className="mt-1 block text-muted">
                  Google Analytics e Microsoft Clarity: medição de visitas e mapas de cliques, com cookies. Desativada
                  por defeito.
                </span>
              </span>
              <input
                id="cookie-analytics"
                type="checkbox"
                checked={analyticsChoice}
                onChange={(event) => setChoice(event.target.checked)}
                className="mt-1 h-5 w-5 accent-[var(--primary)]"
              />
            </label>
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            className="button button-primary"
            onClick={() => decide(true)}
          >
            Aceitar
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={() => decide(false)}
          >
            Recusar
          </button>
          {configuring ? (
            <button
              type="button"
              className="button button-secondary"
              onClick={() => decide(analyticsChoice)}
            >
              Guardar seleção
            </button>
          ) : (
            <button
              type="button"
              className="button button-secondary"
              onClick={() => {
                setChoice(null);
                setConfiguring(true);
              }}
            >
              Configurar
            </button>
          )}
          {reopened ? (
            <button
              type="button"
              className="button button-secondary"
              onClick={close}
            >
              Fechar
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
