"use client";

import { useEffect } from "react";

/**
 * Separador aberto antes de um deploy: o Next já faz recarregamento completo quando pede RSC novo
 * (deploymentId), mas uma navegação servida pela cache de prefetch do separador (payload antigo)
 * pede chunks que o deploy novo já não tem. Se um script de /_next/static/ falhar, recarrega em vez
 * de deixar a página a meio, indo para o link clicado há instantes (ou recarregando a atual).
 * Uma vez por minuto no máximo, para nunca entrar em ciclo (ex.: CDN ou rede em baixo).
 * Não renderiza nada.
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
        return; // sem sessionStorage não há como garantir que não entra em ciclo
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
