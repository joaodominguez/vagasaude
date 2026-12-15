"use client";

import { useEffect, useState } from "react";

/**
 * Etiqueta «há 3 h» do bloco «Novas no site». Calculada no browser: a ficha fica até 6 h na
 * cache do Cloudflare, por isso um texto feito no servidor ficaria errado.
 * Até hidratar mostra «Nova»; o <time dateTime> dá a hora exata a quem lê o HTML.
 */
function label(iso: string, now: number) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "Nova";
  const min = Math.max(1, Math.round((now - t) / 60_000));
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d <= 1 ? "ontem" : `há ${d} dias`;
}

export function FreshAge({ iso }: { iso: string }) {
  const [text, setText] = useState("Nova");
  useEffect(() => setText(label(iso, Date.now())), [iso]);
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {text}
    </time>
  );
}
