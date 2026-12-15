"use client";

import { useEffect, useState } from "react";

/**
 * Etiqueta «hace 3 h» del bloque «Nuevas en la web». Se calcula en el navegador: la ficha queda
 * hasta 6 h en la caché de Cloudflare, así que un texto hecho en el servidor saldría desfasado.
 * Hasta hidratar muestra «Nueva»; el <time dateTime> da la hora exacta a quien lee el HTML.
 */
function label(iso: string, now: number) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "Nueva";
  const min = Math.max(1, Math.round((now - t) / 60_000));
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d <= 1 ? "ayer" : `hace ${d} días`;
}

export function FreshAge({ iso }: { iso: string }) {
  const [text, setText] = useState("Nueva");
  useEffect(() => setText(label(iso, Date.now())), [iso]);
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {text}
    </time>
  );
}
