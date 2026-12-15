"use client";

import { useEffect, useState } from "react";

/**
 * Etichetta «5 h fa» del blocco «Nuove sul sito». Calcolata nel browser: la scheda resta fino a
 * 6 h nella cache di Cloudflare, quindi un testo generato dal server sarebbe sbagliato.
 * Fino all'idratazione mostra «Nuova»; <time dateTime> dà l'ora esatta a chi legge l'HTML.
 */
function label(iso: string, now: number) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "Nuova";
  const min = Math.max(1, Math.round((now - t) / 60_000));
  if (min < 60) return `${min} min fa`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h fa`;
  const d = Math.round(h / 24);
  return d <= 1 ? "ieri" : `${d} giorni fa`;
}

export function FreshAge({ iso }: { iso: string }) {
  const [text, setText] = useState("Nuova");
  useEffect(() => setText(label(iso, Date.now())), [iso]);
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {text}
    </time>
  );
}
