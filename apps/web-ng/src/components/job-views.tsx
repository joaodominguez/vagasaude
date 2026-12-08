"use client";

import { useEffect, useState } from "react";
import { Eye } from "lucide-react";
import { LOCALE } from "@/lib/format";

/**
 * "N people viewed this job in the last 7 days". Asks the API for the number after load
 * (the page is cached): if there is no number (below threshold, error, API off) nothing is shown and the layout does not shift.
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
      {/* Icon aligned with the first line of text (on phones the text takes 2 lines). */}
      <Eye size={16} className="mt-[0.2em] shrink-0" aria-hidden="true" />
      <span>
        <strong className="text-foreground">{new Intl.NumberFormat(LOCALE).format(views)} {views === 1 ? "person" : "people"}</strong>{" "}
        viewed this job in the last 7 days
      </span>
    </p>
  );
}
