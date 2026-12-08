import { NextResponse } from "next/server";
import {
  upsertAlertSubscription,
  type AlertFilters,
} from "@/lib/alerts";
import { buildAlertConfirmEmail } from "@/lib/alert-digest";
import { isEmailConfigured, sendEmail } from "@/lib/email";
import { alertsEnabled } from "@/lib/feature-flags";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SECTORS = new Set(["Public", "Private", "NGO & International"]);

function readFilter(value: unknown) {
  if (typeof value !== "string") return null;
  const cleaned = value.trim();
  return cleaned.length > 0 ? cleaned : null;
}

export async function POST(request: Request) {
  // Signup is switched off until ALERTS_ENABLED=1 (digest/manage/unsubscribe keep working).
  if (!alertsEnabled()) {
    return NextResponse.json({ error: "alerts_disabled" }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as {
    email?: unknown;
    district?: unknown;
    profession?: unknown;
    sector?: unknown;
  } | null;

  const email =
    typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    return NextResponse.json({ error: "Invalid email address." }, { status: 400 });
  }

  const filters: Partial<AlertFilters> = {
    district: readFilter(body?.district),
    profession: readFilter(body?.profession),
    sector: readFilter(body?.sector),
  };

  if (filters.sector && !SECTORS.has(filters.sector)) {
    return NextResponse.json({ error: "Invalid sector." }, { status: 400 });
  }

  const { alert, created, needsConfirmation } = await upsertAlertSubscription({
    email,
    filters,
  });

  let emailSent = false;
  let emailError: string | null = null;

  if (isEmailConfigured() && needsConfirmation) {
    const result = await sendEmail({
      to: email,
      ...(await buildAlertConfirmEmail(alert)),
    });
    emailSent = result.ok;
    emailError = result.ok ? null : result.error;
  }

  const message = needsConfirmation
    ? emailSent
      ? "We have sent you a confirmation email. Confirm your subscription to activate the alert."
      : "Your email has been registered. If you do not receive the confirmation, please check again later."
    : "Preferences updated. Your alert stays active.";

  return NextResponse.json(
    {
      ok: true,
      created,
      needsConfirmation,
      emailSent,
      emailConfigured: isEmailConfigured(),
      status: alert.status,
      message,
      ...(emailError ? { emailError } : {}),
    },
    { status: 201 },
  );
}
