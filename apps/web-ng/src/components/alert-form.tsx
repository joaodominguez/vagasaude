"use client";

import { CheckCircle2, LoaderCircle, Mail } from "lucide-react";
import { FormEvent, useState } from "react";
import { trackEvent } from "@/lib/track-event";
import { districts, professions, sectors } from "@/lib/taxonomies";

export function AlertForm({
  band = false,
  compact = false,
  defaultDistrict = "",
  defaultProfession = "",
  defaultSector = "",
  enabled = false,
}: {
  /**
   * Alerts are hidden unless alertsEnabled() (src/lib/feature-flags.ts) is true. This is a client
   * component, so the server parent must pass `enabled={alertsEnabled()}`; the default is off.
   */
  enabled?: boolean;
  /** Variant of the home page "Alerts" band (dark background): selects in a row + email + button. */
  band?: boolean;
  compact?: boolean;
  defaultDistrict?: string;
  defaultProfession?: string;
  defaultSector?: string;
}) {
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">(
    "idle",
  );
  const [message, setMessage] = useState(
    "We have sent you a confirmation email. Confirm your subscription to activate the alert.",
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("loading");
    const form = new FormData(event.currentTarget);
    let response: Response;
    try {
      response = await fetch("/api/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.get("email"),
          district: form.get("district") || null,
          profession: form.get("profession") || null,
          sector: form.get("sector") || null,
        }),
      });
    } catch {
      // No network / request aborted: show the error instead of staying in the loading state.
      setStatus("error");
      return;
    }

    if (!response.ok) {
      setStatus("error");
      return;
    }

    const data = (await response.json().catch(() => null)) as {
      emailSent?: boolean;
      needsConfirmation?: boolean;
      message?: string;
    } | null;

    if (data?.message) {
      setMessage(data.message);
    } else if (data?.needsConfirmation && data.emailSent) {
      setMessage(
        "We have sent you a confirmation email. Confirm your subscription to activate the alert.",
      );
    } else if (data?.needsConfirmation) {
      setMessage(
        "Your email has been registered. If you do not receive the confirmation, please check again later.",
      );
    } else {
      setMessage("Preferences updated. Your alert stays active.");
    }

    trackEvent("alert_signup");
    setStatus("success");
  }

  if (!enabled) return null;

  if (status === "success") {
    return (
      <div
        role="status"
        className="flex items-start gap-3 rounded-xl bg-success-soft p-4 text-sm text-success"
      >
        <CheckCircle2 className="mt-0.5 shrink-0" size={19} />
        <p>
          <strong className="block">Almost done.</strong>
          {message}
        </p>
      </div>
    );
  }

  if (band) {
    return (
      <form onSubmit={submit} className="alert-band-form">
        <div className="alert-band-row">
          <label>
            <span className="sr-only">Profession</span>
            <select name="profession" defaultValue={defaultProfession}>
              <option value="">All professions</option>
              {professions.map((profession) => (
                <option key={profession} value={profession}>
                  {profession}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">State</span>
            <select name="district" defaultValue={defaultDistrict}>
              <option value="">All of Nigeria</option>
              {districts.map((district) => (
                <option key={district} value={district}>
                  {district}
                </option>
              ))}
            </select>
          </label>
        </div>
        <input type="hidden" name="sector" value={defaultSector} />
        <label>
          <span className="sr-only">Your email</span>
          <input
            required
            type="email"
            name="email"
            placeholder="name@example.com"
            autoComplete="email"
            inputMode="email"
          />
        </label>
        <button className="alert-band-submit" type="submit" disabled={status === "loading"}>
          {status === "loading" && <LoaderCircle className="animate-spin" size={17} />}
          Create free alert
        </button>
        {status === "error" && (
          <p role="alert" className="alert-band-error">
            We could not create your alert. Please try again.
          </p>
        )}
        <small>No spam. Only new jobs that match your choices. Our emails measure opens and clicks so we can improve the service.</small>
      </form>
    );
  }

  return (
    <form onSubmit={submit} className={compact ? "space-y-3" : "space-y-4"}>
      <label className="block">
        <span className="mb-2 block text-sm font-semibold">Your email</span>
        <span className="input-shell">
          <Mail aria-hidden="true" size={18} />
          <input
            required
            type="email"
            name="email"
            placeholder="name@example.com"
            autoComplete="email"
          />
        </span>
      </label>

      {!compact ? (
        <>
          <label className="block">
            <span className="mb-2 block text-sm font-semibold">State</span>
            <select
              name="district"
              defaultValue={defaultDistrict}
              className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm"
            >
              <option value="">All of Nigeria</option>
              {districts.map((district) => (
                <option key={district} value={district}>
                  {district}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-semibold">Profession</span>
            <select
              name="profession"
              defaultValue={defaultProfession}
              className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm"
            >
              <option value="">All</option>
              {professions.map((profession) => (
                <option key={profession} value={profession}>
                  {profession}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-semibold">Sector</span>
            <select
              name="sector"
              defaultValue={defaultSector}
              className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm"
            >
              <option value="">All</option>
              {sectors.map((sector) => (
                <option key={sector} value={sector}>
                  {sector}
                </option>
              ))}
            </select>
          </label>
        </>
      ) : (
        <>
          <input type="hidden" name="district" value={defaultDistrict} />
          <input type="hidden" name="profession" value={defaultProfession} />
          <input type="hidden" name="sector" value={defaultSector} />
        </>
      )}

      <button
        className="button button-primary w-full"
        type="submit"
        disabled={status === "loading"}
      >
        {status === "loading" && (
          <LoaderCircle className="animate-spin" size={17} />
        )}
        Create free alert
      </button>
      {status === "error" && (
        <p role="alert" className="text-sm text-danger">
          We could not create your alert. Please try again.
        </p>
      )}
      <p className="text-xs leading-5 text-muted">
        {!compact && "No spam. You confirm by email and can unsubscribe at any time. "}
        Our emails measure opens and clicks so we can improve the service.
      </p>
    </form>
  );
}
