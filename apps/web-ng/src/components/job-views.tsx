"use client";

import { useEffect, useState } from "react";
import { Eye } from "lucide-react";

/**
 * «N persone hanno visto questa offerta negli ultimi 7 giorni» (D12). Chiede il numero all'API dopo il caricamento
 * (la pagina è in cache): se non c'è numero (sotto soglia, errore, API spenta) non mostra nulla e non sposta il layout.
 */
export function JobViews({ slug }: { slug: string }) {
  const [views, setViews] = useState<number | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/job-views/${encodeURIComponent(slug)}`, { signal: ctrl.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { views?: number | null } | null) => {
        if (typeof data?.views === "number") setViews(data.views);
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [slug]);

  if (views == null) return null;
  return (
    <p className="flex items-start gap-2 text-sm text-muted" data-job-views={views}>
      {/* Ícone alinhado com a 1.ª linha do texto (no telemóvel o texto ocupa 2 linhas). */}
      <Eye size={16} className="mt-[0.2em] shrink-0" aria-hidden="true" />
      <span>
        <strong className="text-foreground">{new Intl.NumberFormat("it-IT").format(views)} persone</strong> hanno
        visto questa offerta negli ultimi 7 giorni
      </span>
    </p>
  );
}
