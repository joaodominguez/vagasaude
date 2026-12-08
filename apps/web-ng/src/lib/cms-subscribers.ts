import http from "node:http";
import https from "node:https";

/**
 * Two-way subscriptions (S2): after each write of alerts.json the site sends the CMS the full list;
 * the CMS mirrors it (creates/updates/deletes). In the background: it never delays or fails the visitor's request.
 * Enabled only with CMS_SUBSCRIBERS_PUSH=1 + CMS_URL + CMS_TENANT + CMS_INGEST_TOKEN. If the CMS fails, the CMS's
 * 10-minute sync (which reads alerts.json) corrects the state. Contains emails and tokens: localhost only.
 */
type PushAlert = Record<string, unknown>;

const TIMEOUT_MS = 3_000;

export function pushAlertsToCms(alerts: readonly PushAlert[]) {
  const base = process.env.CMS_URL?.replace(/\/$/, "");
  const tenant = process.env.CMS_TENANT;
  const token = process.env.CMS_INGEST_TOKEN;
  if (process.env.CMS_SUBSCRIBERS_PUSH !== "1" || !base || !tenant || !token) return;
  let body: string;
  try {
    body = JSON.stringify({ updatedAt: new Date().toISOString(), alerts });
  } catch {
    return;
  }
  try {
    const url = new URL(`${base}/api/subscribers/site-push`);
    url.searchParams.set("tenant", tenant);
    const mod = url.protocol === "https:" ? https : http;
    const req = mod.request(
      url,
      {
        method: "POST",
        timeout: TIMEOUT_MS,
        headers: {
          "content-type": "application/json",
          "content-length": Buffer.byteLength(body),
          authorization: `Bearer ${token}`,
        },
      },
      (res) => {
        res.resume();
        if (res.statusCode !== 200) console.warn(`[cms-subscribers] CMS responded ${res.statusCode}`);
      },
    );
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", (error) => console.warn(`[cms-subscribers] error sending to the CMS: ${error.message}`));
    req.end(body);
  } catch (error) {
    console.warn(`[cms-subscribers] error preparing the request: ${(error as Error).message}`);
  }
}
