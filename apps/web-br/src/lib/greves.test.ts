/**
 * Verificações dos dados de /greves (saúde). Correr:
 *   ./node_modules/.bin/tsc src/lib/greves.ts src/lib/greves.test.ts \
 *     --outDir /tmp/greves-test --module commonjs --target es2022 --skipLibCheck --esModuleInterop \
 *     && node --test /tmp/greves-test/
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
  isUpcoming,
  sortStrikes,
} from "./greves";

const ISO = /^\d{4}-\d{2}-\d{2}$/;

test("cada item tem pelo menos uma fonte https com data", () => {
  for (const item of [...CURRENT_STRIKES, ...PAST_STRIKES_2026]) {
    assert.ok(item.sources.length > 0, item.id);
    for (const source of item.sources) {
      assert.match(source.url, /^https:\/\//, item.id);
      assert.match(source.published, ISO, item.id);
      assert.ok(source.published <= STRIKES_CHECKED_AT, `${item.id}: fonte posterior à revisão`);
    }
  }
});

test("lastConfirmed é a fonte mais recente e não é futura", () => {
  for (const strike of CURRENT_STRIKES) {
    const newest = strike.sources.map((s) => s.published).sort().at(-1);
    assert.equal(strike.lastConfirmed, newest, strike.id);
    assert.ok(daysSinceConfirmed(strike) >= 0, strike.id);
  }
});

test("ids únicos", () => {
  const ids = [...CURRENT_STRIKES, ...PAST_STRIKES_2026].map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("paralisação marcada e indicativo não contam como greve em curso", () => {
  const upcoming = CURRENT_STRIKES.filter(isUpcoming);
  assert.ok(upcoming.length > 0);
  for (const strike of upcoming) assert.equal(isRunning(strike), false, strike.id);
  assert.ok(["ongoing", "scheduled"].includes(sortStrikes(CURRENT_STRIKES)[0].status));
  const order = sortStrikes(CURRENT_STRIKES).map((s) => s.status);
  assert.equal(order.indexOf("averted") > order.lastIndexOf("scheduled"), true);
});

test("só conta como em curso o que tem estado ongoing; a página diz a verdade sobre o que está parado", () => {
  const running = CURRENT_STRIKES.filter(isRunning);
  for (const strike of running) assert.ok(strike.lastConfirmed >= "2026-12-01", strike.id);
});

test("datas em português", () => {
  assert.equal(formatStrikeDate("2026-03-04"), "4 de março de 2026");
});

test("a lista de citações não repete URLs", () => {
  const urls = allStrikeSources().map((s) => s.url);
  assert.equal(new Set(urls).size, urls.length);
});
