/**
 * Vagas não vistas (25y). Correr: npx --no-install tsx --test src/lib/unseen-expiry.test.ts
 */
import test from "node:test";
import assert from "node:assert/strict";
import { expireLongUnseen } from "./unseen-expiry";

const NOW = "2026-12-09T12:00:00.000Z";
const daysAgo = (d: number) => new Date(Date.parse(NOW) - d * 86400000).toISOString();
const job = (source: string, seenDaysAgo: number, extra: Record<string, unknown> = {}) => ({
  source,
  status: "published",
  lastSeenAt: daysAgo(seenDaysAgo),
  updatedAt: daysAgo(seenDaysAgo),
  expiresAt: null as string | null,
  ...extra,
});

test("fonte a 0: expira as não vistas há > 7 dias, fica a de 5 dias", () => {
  const jobs = [job("sesaram", 22), job("sesaram", 5)];
  assert.equal(expireLongUnseen(jobs, "sesaram", true, NOW), 1);
  assert.deepEqual(jobs.map((j) => j.status), ["expired", "published"]);
  assert.equal(jobs[0].updatedAt, NOW);
});

test("fonte com vagas no lote (ou lote incompleto): a regra dos 7 dias não se aplica", () => {
  const jobs = [job("sesaram", 22)];
  assert.equal(expireLongUnseen(jobs, "sesaram", false, NOW), 0);
});

test("outras fontes: só ao fim de 30 dias (fonte desligada)", () => {
  const jobs = [job("boib", 18), job("boib", 31)];
  assert.equal(expireLongUnseen(jobs, "cuf", false, NOW), 1);
  assert.deepEqual(jobs.map((j) => j.status), ["published", "expired"]);
});

test("prazo de candidatura no futuro (ISO ou dd/mm/aaaa) ou ilegível: fica", () => {
  const jobs = [
    job("bopv", 15, { expiresAt: "2026-12-20" }),
    job("bopv", 15, { expiresAt: "20/12/2026" }),
    job("bopv", 15, { expiresAt: "até ao fim do mês" }),
    job("bopv", 15, { expiresAt: "2026-12-01" }),
  ];
  assert.equal(expireLongUnseen(jobs, "bopv", true, NOW), 1);
  assert.deepEqual(jobs.map((j) => j.status), ["published", "published", "published", "expired"]);
});

test("só mexe em publicadas", () => {
  const jobs = [job("x", 40, { status: "pending_review" }), job("x", 40, { status: "expired" })];
  assert.equal(expireLongUnseen(jobs, "x", true, NOW), 0);
});
