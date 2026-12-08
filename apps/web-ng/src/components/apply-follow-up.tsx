"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Bookmark, PartyPopper, Send, X } from "lucide-react";
import { AlertForm } from "@/components/alert-form";
import { SocialAlertLinks } from "@/components/social-alert-links";
import { trackEvent } from "@/lib/track-event";

/**
 * Follow-up after "Apply" + "was this useful?".
 * When the visitor clicks "Apply", goes to the employer's site and then returns to this tab (browser tab visible
 * again after at least 4 seconds), a sheet appears: "Did you apply?" -> if yes, a pre-filled alert for similar jobs
 * + WhatsApp/Telegram channels (only when alerts are enabled); in both cases "Was this job useful?" thumbs up/down.
 * Once per job and per session (sessionStorage); no personal data, only counts per source.
 *
 * Alerts: this is a client component, so the server parent passes `alertsEnabled={alertsEnabled()}`
 * (src/lib/feature-flags.ts). When off, no alert form or social channels are shown.
 */
type Step = "hidden" | "ask" | "yes" | "no" | "done";
const AWAY_MS = 4000;

export function ApplyFollowUp({
  slug,
  profession,
  district,
  source,
  alertsEnabled = false,
}: {
  slug: string;
  profession: string;
  district: string;
  source: string;
  alertsEnabled?: boolean;
}) {
  const [step, setStep] = useState<Step>("hidden");
  const [voted, setVoted] = useState(false);
  const leftAt = useRef<number | null>(null);
  const key = `os-apply-${slug}`;
  const ev = { job_slug: slug, source };

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const link = (event.target as Element | null)?.closest?.("a[data-apply]");
      if (!(link instanceof HTMLAnchorElement) || link.dataset.jobSlug !== slug) return;
      try {
        if (sessionStorage.getItem(key)) return;
      } catch {}
      leftAt.current = Date.now();
    }
    function onVisible() {
      if (document.visibilityState !== "visible" || leftAt.current == null) return;
      if (Date.now() - leftAt.current < AWAY_MS) return;
      leftAt.current = null;
      try {
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, "1");
      } catch {}
      setStep("ask");
      trackEvent("apply_return", ev);
    }
    document.addEventListener("click", onClick, { capture: true });
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("click", onClick, { capture: true });
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
    // ev and key only depend on slug/source
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, source]);

  const open = step !== "hidden" && step !== "done";
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setStep("done");
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (step === "hidden" || step === "done") return null;

  const close = () => setStep("done");
  const answer = (yes: boolean) => {
    trackEvent(yes ? "applied_yes" : "applied_no", ev);
    setStep(yes ? "yes" : "no");
  };
  const vote = (useful: boolean) => {
    trackEvent(useful ? "job_useful" : "job_not_useful", ev);
    setVoted(true);
  };

  // Portal on <body>: inside the job page an ancestor creates a stacking context and the fixed
  // "Apply" bar (z-40) ended up above the sheet on phones.
  return createPortal(
    <div className="apply-fu-overlay" onClick={close} role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="apply-follow-up-title"
        className="apply-fu-sheet"
        onClick={(event) => event.stopPropagation()}
      >
        <span className="apply-fu-handle md:hidden" aria-hidden="true" />
        <button type="button" onClick={close} className="apply-fu-close" aria-label="Close">
          <X size={18} aria-hidden="true" />
        </button>

        {step === "ask" && (
          <div className="space-y-4">
            <span className="apply-fu-icon" aria-hidden="true">
              <Send size={22} />
            </span>
            <div>
              <p id="apply-follow-up-title" className="apply-fu-title">
                Did you apply?
              </p>
              <p className="mt-1 text-sm text-muted">It helps us see which jobs really work.</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="button button-primary" onClick={() => answer(true)}>
                Yes, I did
              </button>
              <button type="button" className="button button-secondary" onClick={() => answer(false)}>
                Not yet
              </button>
            </div>
          </div>
        )}

        {step === "yes" && (
          <div className="space-y-4">
            <span className="apply-fu-icon" aria-hidden="true">
              <PartyPopper size={22} />
            </span>
            <div>
              <p id="apply-follow-up-title" className="apply-fu-title">
                Good luck!
              </p>
              <p className="mt-1 text-sm text-muted">
                {alertsEnabled ? "We will let you know when similar jobs are posted" : "Browse similar jobs any time"}
                {profession || district ? (
                  <>
                    : <strong className="text-foreground">{[profession, district].filter(Boolean).join(" · ")}</strong>
                  </>
                ) : null}
                .
              </p>
            </div>
            {alertsEnabled && (
              <>
                <AlertForm enabled compact defaultDistrict={district} defaultProfession={profession} />
                <div className="apply-fu-channels">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted">Or follow our channels</span>
                  <SocialAlertLinks enabled />
                </div>
              </>
            )}
          </div>
        )}

        {step === "no" && (
          <div className="space-y-2">
            <span className="apply-fu-icon" aria-hidden="true">
              <Bookmark size={22} />
            </span>
            <p id="apply-follow-up-title" className="apply-fu-title">
              No problem
            </p>
            <p className="text-sm text-muted">You can find it again in your saved jobs or in search whenever you like.</p>
          </div>
        )}

        {(step === "yes" || step === "no") && (
          <div className="apply-fu-feedback">
            {voted ? (
              <span className="text-sm text-muted">Thanks for your feedback!</span>
            ) : (
              <>
                <span className="text-sm text-muted">Was this job useful?</span>
                <div className="flex gap-2">
                  <button type="button" className="apply-fu-vote" onClick={() => vote(true)} aria-label="Yes, useful">
                    👍
                  </button>
                  <button type="button" className="apply-fu-vote" onClick={() => vote(false)} aria-label="No, not useful">
                    👎
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
