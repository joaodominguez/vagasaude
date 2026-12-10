"use client";

import { CheckCircle2, LoaderCircle, Lock } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { BRAZIL_STATES } from "@/lib/brazil-states";
import { trackEvent } from "@/lib/track-event";

const SECTORS = ["Privado", "Público", "Filantrópico"];
const EXPERIENCE = ["Menos de 2 anos", "2 a 4 anos", "5 a 9 anos", "10 anos ou mais"];
const DONE_KEY = "salary-report-sent";

/**
 * D13: formulário anónimo «Compartilhe seu salário». Sem nome, email ou texto livre.
 * Depois de enviar, o aviso fica guardado neste navegador (localStorage) para não pedir de novo.
 */
export function SalaryReportForm({
  roles,
  defaultRole,
  defaultState = "",
}: {
  roles: Array<{ slug: string; label: string }>;
  defaultRole: string;
  defaultState?: string;
}) {
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      if (localStorage.getItem(DONE_KEY)) setStatus("success");
    } catch {
      // sem acesso ao armazenamento: mostra o formulário
    }
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("loading");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/salary-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(form.entries())),
      });
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(data?.error ?? "Não foi possível enviar. Tente novamente.");
        setStatus("error");
        return;
      }
    } catch {
      setError("Sem conexão. Tente novamente.");
      setStatus("error");
      return;
    }
    try {
      localStorage.setItem(DONE_KEY, new Date().toISOString().slice(0, 10));
    } catch {
      // ignora
    }
    trackEvent("salary_report", { role: String(form.get("role") ?? "") });
    setStatus("success");
  }

  if (status === "success") {
    return (
      <p className="flex items-start gap-3 rounded-xl bg-success-soft p-4 text-sm leading-6 text-success">
        <CheckCircle2 size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
        Obrigado! Sua resposta anônima foi registrada. Os valores aparecem nesta página quando houver pelo menos 5
        respostas para a mesma função.
      </p>
    );
  }

  const field = "mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-normal";
  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm font-semibold">
        Função
        <select name="role" defaultValue={defaultRole} required className={field}>
          {roles.map((role) => (
            <option key={role.slug} value={role.slug}>
              {role.label.charAt(0).toUpperCase() + role.label.slice(1)}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm font-semibold">
        Estado
        <select name="state" defaultValue={defaultState} required className={field}>
          <option value="" disabled>
            Escolha
          </option>
          {BRAZIL_STATES.map((state) => (
            <option key={state.uf} value={state.name}>
              {state.name}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm font-semibold">
        Setor
        <select name="sector" defaultValue="" required className={field}>
          <option value="" disabled>
            Escolha
          </option>
          {SECTORS.map((sector) => (
            <option key={sector}>{sector}</option>
          ))}
        </select>
      </label>
      <label className="text-sm font-semibold">
        Experiência na função
        <select name="experience" defaultValue="" required className={field}>
          <option value="" disabled>
            Escolha
          </option>
          {EXPERIENCE.map((band) => (
            <option key={band}>{band}</option>
          ))}
        </select>
      </label>
      <label className="text-sm font-semibold sm:col-span-2">
        Salário bruto mensal (R$)
        <input
          name="amount"
          inputMode="numeric"
          pattern="[0-9.]*"
          placeholder="Ex.: 3500"
          required
          className={field}
        />
      </label>
      {/* Campo-armadilha para robôs: escondido de pessoas e de leitores de ecrã. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      <div className="sm:col-span-2">
        <button type="submit" className="button button-primary" disabled={status === "loading"}>
          {status === "loading" ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : null}
          Enviar anonimamente
        </button>
        {status === "error" && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {error}
          </p>
        )}
        <p className="mt-3 flex items-start gap-1.5 text-xs leading-5 text-muted">
          <Lock size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
          Anônimo: não pedimos nome nem e-mail e a resposta não fica ligada ao seu IP. Só mostramos valores com 5 ou mais respostas.
        </p>
      </div>
    </form>
  );
}
