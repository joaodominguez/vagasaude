/**
 * Testes do webhook da Emailit (assinatura e conversão de eventos).
 * Correr: compilar com um tsconfig que tenha paths {"@/*": ["src/*"]}, module commonjs,
 * esModuleInterop e types ["node"], e depois `node --test <out>/lib/email-events-emailit.test.js`.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { fromEmailit, toLine, verifyEmailit } from "./email-events-webhook";

const secret = "whsec_" + "ab".repeat(32);
const body = JSON.stringify([{ event_id: "evt_1", type: "email.delivered" }]);

test("verifyEmailit accepts a valid signature and rejects others", () => {
  const ts = "1796720000";
  const sig = createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");
  assert.equal(verifyEmailit(secret, { timestamp: ts, signature: sig }, body, 1796720010), true);
  assert.equal(verifyEmailit(secret, { timestamp: ts, signature: sig }, body + " ", 1796720010), false);
  assert.equal(verifyEmailit(secret, { timestamp: ts, signature: sig }, body, 1796721000), false);
  assert.equal(verifyEmailit("", { timestamp: ts, signature: sig }, body, 1796720010), false);
});

test("delivered event maps to the site's line", () => {
  const p = fromEmailit({
    type: "email.delivered",
    object: {
      id: "em_123",
      from: "avvisi@offertesanita.it",
      to: "a@example.com",
      subject: "Nuove offerte",
      meta: { site: "offertesanita_it", campaign: "avviso_giornaliero" },
      created_at: "2026-12-08T11:00:00Z",
    },
  });
  const r = toLine(p!);
  assert.equal(r?.dir, "offertesanita");
  assert.equal(r?.line.type, "delivered");
  assert.equal(r?.line.email_id, "em_123");
  assert.equal(r?.line.campaign, "avviso_giornaliero");
});

test("clicked event keeps only path + utm of the link", () => {
  const p = fromEmailit({
    type: "email.clicked",
    data: {
      object: {
        id: "click_1",
        link: { url: "https://medjobs.ng/jobs/x?utm_campaign=alert_daily&token=secret" },
        email: { id: "em_9", mail_from: "alerts@medjobs.ng", rcpt_to: "b@example.com" },
      },
    },
  });
  const r = toLine(p!);
  assert.equal(r?.dir, "medjobs");
  assert.equal(r?.line.type, "clicked");
  assert.equal(r?.line.email_id, "em_9");
  assert.equal(r?.line.link, "/jobs/x?utm_campaign=alert_daily");
});

test("unknown event types are ignored", () => {
  assert.equal(fromEmailit({ type: "contact.created", object: { id: "c_1" } }), null);
});
