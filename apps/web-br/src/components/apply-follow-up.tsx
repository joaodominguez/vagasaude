"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Bookmark, PartyPopper, Send, X } from "lucide-react";
import { AlertForm } from "@/components/alert-form";
import { SocialAlertLinks } from "@/components/social-alert-links";
import { trackEvent } from "@/lib/track-event";

/**
 * Retorno depois de «Candidatar-se» (E15) + «a vaga foi útil?» (D14). Mesmo desenho do IT (validado 03/12).
 * Quando a pessoa clica em «Candidatar-se», vai ao site da empresa e volta a este separador (visível de novo depois de
 * pelo menos 4 segundos), aparece um painel: «Você se candidatou?» → se sim, alerta de vagas parecidas já preenchido +
 * canais WhatsApp/Telegram; nos dois casos «Esta vaga foi útil?» 👍/👎.
 * Uma vez por vaga e por sessão (sessionStorage); sem dados pessoais, só contagens por fonte.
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
  const key = `vs-apply-${slug}`;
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
    // ev e key dependem só de slug/source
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

  // Portal no <body>: dentro da página um antepassado cria um contexto de sobreposição e a barra fixa
  // «Candidatar-se» (z-40) ficava por cima do painel no telemóvel.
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
        <button type="button" onClick={close} className="apply-fu-close" aria-label="Fechar">
          <X size={18} aria-hidden="true" />
        </button>

        {step === "ask" && (
          <div className="space-y-4">
            <span className="apply-fu-icon" aria-hidden="true">
              <Send size={22} />
            </span>
            <div>
              <p id="apply-follow-up-title" className="apply-fu-title">
                Você se candidatou?
              </p>
              <p className="mt-1 text-sm text-muted">Isso nos ajuda a saber quais vagas funcionam de verdade.</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="button button-primary" onClick={() => answer(true)}>
                Sim, já me candidatei
              </button>
              <button type="button" className="button button-secondary" onClick={() => answer(false)}>
                Ainda não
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
                Boa sorte!
              </p>
              <p className="mt-1 text-sm text-muted">
                A gente te avisa quando saírem vagas parecidas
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
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">Ou siga os canais</span>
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
              Sem problema
            </p>
            <p className="text-sm text-muted">Você encontra a vaga nos favoritos ou na busca quando quiser.</p>
          </div>
        )}

        {(step === "yes" || step === "no") && (
          <div className="apply-fu-feedback">
            {voted ? (
              <span className="text-sm text-muted">Obrigado pelo retorno!</span>
            ) : (
              <>
                <span className="text-sm text-muted">Esta vaga foi útil?</span>
                <div className="flex gap-2">
                  <button type="button" className="apply-fu-vote" onClick={() => vote(true)} aria-label="Sim, foi útil">
                    👍
                  </button>
                  <button type="button" className="apply-fu-vote" onClick={() => vote(false)} aria-label="Não foi útil">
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
