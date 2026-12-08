"use client";

import { Heart } from "lucide-react";
import { useFavorites } from "@/lib/use-favorites";

type Props = {
  slug: string;
  size?: number;
  className?: string;
  /** Show text next to the heart ("Save" / "Saved"). */
  withLabel?: boolean;
};

export function FavoriteButton({ slug, size = 18, className = "", withLabel = false }: Props) {
  const { toggle, isFavorite } = useFavorites();
  const active = isFavorite(slug);

  return (
    <button
      type="button"
      aria-label={active ? "Remove from saved jobs" : "Save this job"}
      aria-pressed={active}
      className={`favorite-button ${active ? "is-active" : ""} ${className}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(slug);
      }}
    >
      <Heart
        size={size}
        strokeWidth={active ? 0 : 1.8}
        fill={active ? "currentColor" : "none"}
        aria-hidden="true"
      />
      {withLabel && <span>{active ? "Saved" : "Save"}</span>}
    </button>
  );
}
