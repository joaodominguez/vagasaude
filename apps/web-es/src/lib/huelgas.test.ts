/**
 * Comprobaciones de datos de /huelgas. Ejecutar:
 *   ./node_modules/.bin/tsc src/lib/huelgas.ts src/lib/huelgas.test.ts \
 *     --outDir /tmp/huelgas-test --module commonjs --target es2022 --skipLibCheck --esModuleInterop \
 *     && node --test /tmp/huelgas-test/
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
} from "./huelgas";

const ISO = /^\d{4}-\d{2}-\d{2}$/;

test("cada elemento tiene al menos una fuente https con fecha", () => {
  for (const item of [...CURRENT_STRIKES, ...PAST_STRIKES_2026]) {
    assert.ok(item.sources.length > 0, item.id);
    for (const source of item.sources) {
      assert.match(source.url, /^https:\/\//, item.id);
      assert.match(source.published, ISO, item.id);
      assert.ok(source.published <= STRIKES_CHECKED_AT, `${item.id}: fuente posterior a la revisión`);
    }
  }
});

test("lastConfirmed coincide con la fuente más reciente y no es futura", () => {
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

test("una movilización sin paro no cuenta como paro en curso", () => {
  const imss = CURRENT_STRIKES.find((s) => s.id === "imss-trabajadores-base")!;
  assert.equal(isRunning(imss), false);
  assert.equal(sortStrikes(CURRENT_STRIKES)[0].id, "imss-trabajadores-base");
});

test("fechas escritas en español", () => {
  assert.equal(formatStrikeDate("2026-11-27"), "27 de noviembre de 2026");
});

test("la lista de citas no repite URLs", () => {
  const urls = allStrikeSources().map((s) => s.url);
  assert.equal(new Set(urls).size, urls.length);
});
