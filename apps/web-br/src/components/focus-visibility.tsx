"use client";

import { useEffect } from "react";
import { focusScrollDelta } from "@/lib/focus-visibility";

/**
 * Foco do teclado nunca tapado pelo cabeçalho fixo, pela barra «Candidatar» nem pelo aviso de
 * cookies (WCAG 2.4.11). As alturas vêm do scroll-padding do html (globals.css).
 */
export function FocusVisibility() {
  useEffect(() => {
    function onFocusIn(event: FocusEvent) {
      const el = event.target;
      if (!(el instanceof HTMLElement) || el === document.body) return;
      // Só foco de teclado; e não mexer quando o próprio elemento está numa barra fixa.
      if (!el.matches(":focus-visible") || el.closest("header, .mobile-apply-bar, [role='dialog']")) return;
      const style = getComputedStyle(document.documentElement);
      const rect = el.getBoundingClientRect();
      const delta = focusScrollDelta(
        rect.top,
        rect.bottom,
        window.innerHeight,
        parseFloat(style.scrollPaddingTop) || 0,
        parseFloat(style.scrollPaddingBottom) || 0,
      );
      if (delta !== 0) window.scrollBy({ top: delta });
      // Filas com scroll horizontal (ex. atalhos de profissões): trazer o elemento cortado para dentro.
      if (rect.left < 0 || rect.right > window.innerWidth) el.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, []);
  return null;
}
