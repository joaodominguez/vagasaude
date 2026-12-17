/**
 * Data checks for /strikes. Run:
 *   ./node_modules/.bin/tsc src/lib/strikes.ts src/lib/strikes.test.ts \
 *     --outDir /tmp/strikes-test --module commonjs --target es2022 --skipLibCheck --esModuleInterop \
 *     && node --test /tmp/strikes-test/
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  CURRENT_STRIKES,
  PAST_STRIKES_2026,
  STRIKES_CHECKED_AT,
  allStrikeSources,
  daysSinceConfirmed,
  formatStrikeDate,
  isRunning,
  sortStrikes,
} from "./strikes";

const ISO = /^\d{4}-\d{2}-\d{2}$/;

test("every item has at least one dated https source", () => {
  for (const item of [...CURRENT_STRIKES, ...PAST_STRIKES_2026]) {
    assert.ok(item.sources.length > 0, item.id);
    for (const source of item.sources) {
      assert.match(source.url, /^https:\/\//, item.id);
      assert.match(source.published, ISO, item.id);
      assert.ok(source.published <= STRIKES_CHECKED_AT, `${item.id}: source dated after the check`);
    }
  }
});

test("lastConfirmed matches the newest source and is not in the future", () => {
  for (const strike of CURRENT_STRIKES) {
    const newest = strike.sources.map((s) => s.published).sort().at(-1);
    assert.equal(strike.lastConfirmed, newest, strike.id);
    assert.ok(daysSinceConfirmed(strike) >= 0, strike.id);
  }
});

test("ids are unique", () => {
  const ids = [...CURRENT_STRIKES, ...PAST_STRIKES_2026].map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("strikes in progress come first", () => {
  const sorted = sortStrikes(CURRENT_STRIKES);
  assert.equal(sorted[0].status, "warning-strike");
  assert.equal(sorted[0].id, "namda-warning");
});

test("dates are written out in English", () => {
  assert.equal(formatStrikeDate("2026-12-09"), "9 December 2026");
});

test("citation list has no duplicate URLs", () => {
  const urls = allStrikeSources().map((s) => s.url);
  assert.equal(new Set(urls).size, urls.length);
});

test("a warning strike counts as running only during its announced days", () => {
  const namda = CURRENT_STRIKES.find((s) => s.id === "namda-warning")!;
  assert.equal(isRunning(namda, "2026-12-10"), true);
  assert.equal(isRunning(namda, "2026-12-16"), false);
  // Borno: the 15-18 December warning strike was called off on 13 December.
  const borno = CURRENT_STRIKES.find((s) => s.id === "borno-doctors")!;
  assert.equal(borno.status, "averted");
  assert.equal(isRunning(borno, "2026-12-16"), false);
});
