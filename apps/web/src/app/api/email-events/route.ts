import { fromEmailit, recordEmailEvent, verifyEmailit, verifySvix } from "@/lib/email-events-webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY = 1024 * 1024;

const seen = new Map<string, number>();

function reply(status: number, body = "") {
  return new Response(body || null, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

function remember(id: string) {
  seen.set(id, Date.now());
  if (seen.size > 5000) {
    for (const key of [...seen.keys()].slice(0, 2500)) seen.delete(key);
  }
}

/** Webhook da Emailit: corpo = lista de até 100 eventos, assinatura X-Emailit-Signature. */
async function emailitPost(request: Request, body: string) {
  const secret = process.env.EMAILIT_WEBHOOK_SECRET?.trim() ?? "";
  if (!secret) return reply(503);
  const ok = verifyEmailit(
    secret,
    {
      timestamp: request.headers.get("x-emailit-timestamp"),
      signature: request.headers.get("x-emailit-signature"),
    },
    body,
  );
  if (!ok) return reply(401);

  let events: unknown;
  try {
    events = JSON.parse(body);
  } catch {
    return reply(400);
  }
  const list = (Array.isArray(events) ? events : [events]) as Array<
    Parameters<typeof fromEmailit>[0] & { event_id?: string }
  >;
  for (const event of list) {
    const id = event?.event_id;
    if (id && seen.has(id)) continue;
    const payload = fromEmailit(event);
    if (!payload) continue;
    try {
      await recordEmailEvent(payload);
      if (id) remember(id);
    } catch (error) {
      console.error("email-events: falha a gravar (emailit)", error);
      return reply(500);
    }
  }
  return reply(200);
}

/** Webhook da Resend (Svix) ou da Emailit. Nunca responde com detalhes do payload. */
export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY) return reply(413);
  const body = await request.text();
  if (body.length > MAX_BODY) return reply(413);

  if (request.headers.get("x-emailit-signature")) return emailitPost(request, body);

  const secret = process.env.RESEND_WEBHOOK_SECRET?.trim() ?? "";
  if (!secret) return reply(503);

  const id = request.headers.get("svix-id");
  const ok = verifySvix(
    secret,
    {
      id,
      timestamp: request.headers.get("svix-timestamp"),
      signature: request.headers.get("svix-signature"),
    },
    body,
  );
  if (!ok) return reply(401);

  // Deduplicação das repetições da Svix (em memória).
  if (id) {
    if (seen.has(id)) return reply(200);
    remember(id);
  }

  try {
    await recordEmailEvent(JSON.parse(body));
  } catch (error) {
    if (id) seen.delete(id);
    console.error("email-events: falha a gravar", error);
    return reply(500);
  }
  return reply(200);
}

export function GET() {
  return reply(405);
}
