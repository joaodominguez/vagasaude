/**
 * Email provider switch.
 * EMAIL_PROVIDER unset or "resend": Resend (RESEND_API_KEY), as before.
 * EMAIL_PROVIDER="emailit": Emailit (EMAILIT_API_KEY). Resend tags become Emailit meta,
 * and the Emailit response is normalised to Resend's shape ({ id, message }).
 */

type EmailTag = { name: string; value: string };

export type EmailPayload = {
  from: string;
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  headers?: Record<string, string>;
  tags?: EmailTag[];
  [key: string]: unknown;
};

export type EmailProvider = "resend" | "emailit";

export function emailProvider(): EmailProvider {
  return process.env.EMAIL_PROVIDER?.trim().toLowerCase() === "emailit"
    ? "emailit"
    : "resend";
}

export function emailApiKey(): string {
  const key =
    emailProvider() === "emailit"
      ? process.env.EMAILIT_API_KEY
      : process.env.RESEND_API_KEY;
  return key?.trim() || "";
}

export function buildEmailRequest(
  apiKey: string,
  payload: EmailPayload,
  provider: EmailProvider = emailProvider(),
): { url: string; init: RequestInit } {
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
  if (provider === "resend") {
    return {
      url: "https://api.resend.com/emails",
      init: { method: "POST", headers, body: JSON.stringify(payload) },
    };
  }
  const { tags, ...rest } = payload;
  const meta =
    tags && tags.length
      ? Object.fromEntries(tags.map((tag) => [tag.name, String(tag.value)]))
      : undefined;
  return {
    url: "https://api.emailit.com/v2/emails",
    init: {
      method: "POST",
      headers,
      body: JSON.stringify({ ...rest, ...(meta ? { meta } : {}) }),
    },
  };
}

/** Sends one email and returns a Response whose JSON body has Resend's shape: { id, message }. */
export async function postEmail(
  apiKey: string,
  payload: EmailPayload,
): Promise<Response> {
  const provider = emailProvider();
  const { url, init } = buildEmailRequest(apiKey, payload, provider);
  const response = await fetch(url, init);
  if (provider === "resend") return response;

  const raw = await response.text();
  let data: { id?: string; error?: string; message?: string } = {};
  try {
    data = JSON.parse(raw) as typeof data;
  } catch {
    // keep the raw text as the error
  }
  const message = [data.error, data.message].filter(Boolean).join(": ") || raw;
  return new Response(JSON.stringify({ id: data.id, message }), {
    status: response.status,
    headers: { "Content-Type": "application/json" },
  });
}
