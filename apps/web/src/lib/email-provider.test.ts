/**
 * Testes do email-provider (Resend por omissão, Emailit com EMAIL_PROVIDER=emailit).
 * Correr (na pasta da app): ./node_modules/.bin/tsc src/lib/email-provider.ts src/lib/email-provider.test.ts --outDir /tmp/ep-test --module commonjs --target es2020 --skipLibCheck --types node --esModuleInterop && node --test /tmp/ep-test/email-provider.test.js
 */
import test from "node:test";
import assert from "node:assert/strict";
import { buildEmailRequest, emailApiKey, emailProvider } from "./email-provider";

const payload = {
  from: "Site <avisos@example.com>",
  to: ["a@example.com"],
  subject: "Olá",
  html: "<p>x</p>",
  headers: { "List-Unsubscribe": "<https://example.com/u>" },
  tags: [
    { name: "site", value: "example_com" },
    { name: "campaign", value: "alerta_ativo" },
  ],
};

test("default provider is Resend, body unchanged", () => {
  delete process.env.EMAIL_PROVIDER;
  process.env.RESEND_API_KEY = "re_x";
  process.env.EMAILIT_API_KEY = "secret_y";
  assert.equal(emailProvider(), "resend");
  assert.equal(emailApiKey(), "re_x");
  const { url, init } = buildEmailRequest("re_x", payload);
  assert.equal(url, "https://api.resend.com/emails");
  assert.deepEqual(JSON.parse(String(init.body)), payload);
});

test("EMAIL_PROVIDER=emailit uses Emailit and maps tags to meta", () => {
  process.env.EMAIL_PROVIDER = "emailit";
  assert.equal(emailProvider(), "emailit");
  assert.equal(emailApiKey(), "secret_y");
  const { url, init } = buildEmailRequest("secret_y", payload);
  assert.equal(url, "https://api.emailit.com/v2/emails");
  const body = JSON.parse(String(init.body));
  assert.equal(body.tags, undefined);
  assert.deepEqual(body.meta, { site: "example_com", campaign: "alerta_ativo" });
  assert.deepEqual(body.headers, payload.headers);
  assert.equal((init.headers as Record<string, string>).Authorization, "Bearer secret_y");
  delete process.env.EMAIL_PROVIDER;
});
