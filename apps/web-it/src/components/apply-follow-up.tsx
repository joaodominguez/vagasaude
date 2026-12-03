"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Bookmark, PartyPopper, Send, X } from "lucide-react";
import { AlertForm } from "@/components/alert-form";
import { SocialAlertLinks } from "@/components/social-alert-links";
import { trackEvent } from "@/lib/track-event";

/**
 * Ritorno dopo «Candidati» (E15) + «ti è stata utile?» (D14).
 * Quando la persona clicca su «Candidati», va sul sito dell'ente e poi torna su questa scheda (scheda del browser di
 * nuovo visibile dopo almeno 4 secondi), compare una scheda: «Ti sei candidato/a?» → se sì, avviso con offerte simili
 * già compilato + canali WhatsApp/Telegram; in entrambi i casi «Ti è stata utile?» 👍/👎.
 * Una sola volta per offerta e per sessione (sessionStorage); nessun dato personale, solo conteggi per fonte.
 */
type Step = "hidden" | "ask" | "yes" | "no" | "done";
const AWAY_MS = 4000;

export function ApplyFollowUp({
  slug,
  profession,
  district,
  source,
}: {
  slug: string;
  profession: string;
  district: string;
  source: string;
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
    // ev e key dipendono solo da slug/source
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

  // Portal su <body>: dentro della scheda un antenato crea un contesto di sovrapposizione e la barra fissa
  // «Candidati» (z-40) finiva sopra il foglio su telefono.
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
        <button type="button" onClick={close} className="apply-fu-close" aria-label="Chiudi">
          <X size={18} aria-hidden="true" />
        </button>

        {step === "ask" && (
          <div className="space-y-4">
            <span className="apply-fu-icon" aria-hidden="true">
              <Send size={22} />
            </span>
            <div>
              <p id="apply-follow-up-title" className="apply-fu-title">
                Ti sei candidato/a?
              </p>
              <p className="mt-1 text-sm text-muted">Ci aiuta a capire quali offerte funzionano davvero.</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="button button-primary" onClick={() => answer(true)}>
                Sì, fatto
              </button>
              <button type="button" className="button button-secondary" onClick={() => answer(false)}>
                Non ancora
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
                In bocca al lupo!
              </p>
              <p className="mt-1 text-sm text-muted">
                Ti avvisiamo noi quando escono offerte simili
                {profession || district ? (
                  <>
                    : <strong className="text-foreground">{[profession, district].filter(Boolean).join(" · ")}</strong>
                  </>
                ) : null}
                .
              </p>
            </div>
            <AlertForm compact defaultDistrict={district} defaultProfession={profession} />
            <div className="apply-fu-channels">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">Oppure segui i canali</span>
              <SocialAlertLinks />
            </div>
          </div>
        )}

        {step === "no" && (
          <div className="space-y-2">
            <span className="apply-fu-icon" aria-hidden="true">
              <Bookmark size={22} />
            </span>
            <p id="apply-follow-up-title" className="apply-fu-title">
              Nessun problema
            </p>
            <p className="text-sm text-muted">La ritrovi tra i preferiti o nella ricerca quando vuoi.</p>
          </div>
        )}

        {(step === "yes" || step === "no") && (
          <div className="apply-fu-feedback">
            {voted ? (
              <span className="text-sm text-muted">Grazie del riscontro!</span>
            ) : (
              <>
                <span className="text-sm text-muted">Questa offerta ti è stata utile?</span>
                <div className="flex gap-2">
                  <button type="button" className="apply-fu-vote" onClick={() => vote(true)} aria-label="Sì, utile">
                    👍
                  </button>
                  <button type="button" className="apply-fu-vote" onClick={() => vote(false)} aria-label="No, non utile">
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
