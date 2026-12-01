"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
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

  return (
    <div
      role="dialog"
      aria-labelledby="apply-follow-up-title"
      className="apply-follow-up content-card fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom,0px)+5.25rem)] z-50 max-h-[80vh] overflow-y-auto p-5 shadow-xl md:inset-x-auto md:bottom-6 md:right-6 md:w-[380px]"
    >
      <button
        type="button"
        onClick={close}
        className="absolute right-3 top-3 rounded-full p-1 text-muted hover:text-foreground"
        aria-label="Chiudi"
      >
        <X size={18} aria-hidden="true" />
      </button>

      {step === "ask" && (
        <div className="space-y-3 pr-6">
          <p id="apply-follow-up-title" className="text-base font-semibold text-foreground">
            Ti sei candidato/a a questa offerta?
          </p>
          <div className="flex gap-2">
            <button type="button" className="button button-primary flex-1" onClick={() => answer(true)}>
              Sì
            </button>
            <button type="button" className="button button-secondary flex-1" onClick={() => answer(false)}>
              Non ancora
            </button>
          </div>
        </div>
      )}

      {step === "yes" && (
        <div className="space-y-3 pr-6">
          <p id="apply-follow-up-title" className="text-base font-semibold text-foreground">
            In bocca al lupo! Vuoi ricevere offerte simili?
          </p>
          <p className="text-sm text-muted">
            {[profession, district].filter(Boolean).join(" · ")}. Al massimo 2 email al giorno.
          </p>
          <AlertForm compact defaultDistrict={district} defaultProfession={profession} />
          <SocialAlertLinks />
        </div>
      )}

      {(step === "yes" || step === "no") && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3 text-sm">
          {step === "no" && (
            <p id="apply-follow-up-title" className="basis-full font-semibold text-foreground">
              Nessun problema: la trovi sempre qui tra i preferiti o nella ricerca.
            </p>
          )}
          {voted ? (
            <span className="text-muted">Grazie del riscontro!</span>
          ) : (
            <>
              <span className="basis-full text-muted">Questa offerta ti è stata utile?</span>
              <div className="flex gap-2">
                <button type="button" className="button button-secondary px-4" onClick={() => vote(true)} aria-label="Sì, utile">
                  👍
                </button>
                <button type="button" className="button button-secondary px-4" onClick={() => vote(false)} aria-label="No, non utile">
                  👎
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
