/**
 * Tests of the alert digest rules. Run (in the app folder):
 *   ./node_modules/.bin/tsc src/lib/alert-digest-rules.ts src/lib/alert-digest-rules.test.ts \
 *     --outDir /tmp/ad-test --module commonjs --target es2020 --skipLibCheck --esModuleInterop \
 *     && node --test /tmp/ad-test/
 */
import test from "node:test";
import assert from "node:assert/strict";
import { effectiveSince, localDay, weeklySentEmails } from "./alert-digest-rules";

const LAGOS = "Africa/Lagos";
const NEW_YORK = "America/New_York";
const alerts = [
  { id: "a1", email: "Ana@example.com" },
  { id: "a2", email: "rui@example.com" },
  { id: "a3", email: "ana@example.com" },
];
const state = {
  pt: {
    a1: { date: "2026-11-22", sentAt: "2026-11-22T09:00:00+00:00", resendId: "x" },
    a2: { date: "2026-11-15", sentAt: "2026-11-15T09:00:00+00:00", resendId: "y" },
  },
  es: { a2: { date: "2026-11-22", sentAt: "2026-11-22T19:42:33+00:00" } },
};

test("skips only those who got the weekly digest today (by address, case-insensitive)", () => {
  assert.deepEqual([...weeklySentEmails(state, "pt", alerts, "2026-11-22", LAGOS)], ["ana@example.com"]);
  assert.equal(weeklySentEmails(state, "pt", alerts, "2026-11-23", LAGOS).size, 0);
});

test("uses the market key: es reads es, not pt", () => {
  assert.deepEqual([...weeklySentEmails(state, "es", alerts, "2026-11-22", LAGOS)], ["rui@example.com"]);
  assert.equal(weeklySentEmails(state, "ng", alerts, "2026-11-22", LAGOS).size, 0);
});

test("missing/invalid file: nobody skipped", () => {
  for (const raw of [undefined, null, {}, [], "x", 3, { pt: null }, { pt: "x" }, { pt: { a1: null } }, { es: state.es }]) {
    assert.equal(weeklySentEmails(raw, "pt", alerts, "2026-11-22", LAGOS).size, 0);
  }
});

test("without a valid sentAt: falls back to date", () => {
  const raw = { pt: { a1: { date: "2026-11-22" }, a2: { date: "2026-11-22", sentAt: "garbage" } } };
  assert.deepEqual([...weeklySentEmails(raw, "pt", alerts, "2026-11-22", LAGOS)].sort(), ["ana@example.com", "rui@example.com"]);
});

test("late-evening send: sentAt in the app's time zone decides the day, not the stored date", () => {
  // 01:10Z on the 23rd is still the 22nd in New York but already the 23rd in Lagos.
  const raw = { ng: { a1: { date: "2026-11-23", sentAt: "2026-11-23T01:10:06+00:00" } } };
  assert.equal(localDay("2026-11-23T01:10:06+00:00", NEW_YORK), "2026-11-22");
  assert.equal(localDay("2026-11-23T01:10:06+00:00", LAGOS), "2026-11-23");
  // an end-of-day digest running in New York time: clock.day = 2026-11-22 -> skipped
  assert.deepEqual([...weeklySentEmails(raw, "ng", alerts, "2026-11-22", NEW_YORK)], ["ana@example.com"]);
  // and the next morning (23rd) it is no longer skipped
  assert.equal(weeklySentEmails(raw, "ng", alerts, "2026-11-23", NEW_YORK).size, 0);
});

test("morning send counts on the same local day", () => {
  const raw = { ng: { a1: { date: "2026-11-22", sentAt: "2026-11-22T13:00:00+00:00" } } };
  assert.equal(weeklySentEmails(raw, "ng", alerts, "2026-11-22", LAGOS).size, 1);
});

test("effectiveSince: carryOver moves the window back, capped at the maximum lookback", () => {
  const since = Date.parse("2026-11-22T20:00:00Z");
  const floor = Date.parse("2026-11-19T20:00:00Z");
  const carry = { "ana@example.com": "2026-11-22T08:00:00Z", "velho@example.com": "2026-11-01T00:00:00Z", "mau@example.com": "x" };
  assert.equal(effectiveSince(since, carry, "ana@example.com", floor), Date.parse("2026-11-22T08:00:00Z"));
  assert.equal(effectiveSince(since, carry, "velho@example.com", floor), floor);
  assert.equal(effectiveSince(since, carry, "mau@example.com", floor), since);
  assert.equal(effectiveSince(since, undefined, "ana@example.com", floor), since);
});
