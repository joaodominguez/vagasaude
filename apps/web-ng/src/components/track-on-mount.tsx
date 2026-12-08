"use client";

import { useEffect, useRef } from "react";
import { trackEvent, type TrackEventName } from "@/lib/track-event";

/** Fires an event once on mount (e.g. the alert confirmation page). */
export function TrackOnMount({ event }: { event: TrackEventName }) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    trackEvent(event);
  }, [event]);
  return null;
}
