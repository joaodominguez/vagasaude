import http from "node:http";
import https from "node:https";

/**
 * Inscrições nos 2 lados (S2, 02/12/2026): depois de cada gravação do alerts.json o site envia ao CMS a lista
 * completa; o CMS espelha-a (cria/atualiza/apaga). Em segundo plano: nunca atrasa nem falha o pedido do visitante.
 * Ligado só com CMS_SUBSCRIBERS_PUSH=1 + CMS_URL + CMS_TENANT + CMS_INGEST_TOKEN. Se o CMS falhar, a sincronização
 * de 10 em 10 min do CMS (que lê o alerts.json) acerta o estado. Contém emails e tokens: só por localhost.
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
        if (res.statusCode !== 200) console.warn(`[cms-subscribers] CMS respondeu ${res.statusCode}`);
      },
    );
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", (error) => console.warn(`[cms-subscribers] erro ao enviar ao CMS: ${error.message}`));
    req.end(body);
  } catch (error) {
    console.warn(`[cms-subscribers] erro ao preparar o envio: ${(error as Error).message}`);
  }
}
