/**
 * Pruebas de lib/huelgas. Correr (en la carpeta de la app): npx --no-install tsx --test src/lib/huelgas.test.ts
 */
import test from "node:test";
import assert from "node:assert/strict";
import { buildStrikesView, groupStrikes, isSectorStrike, periodLabel, type Strike } from "./huelgas";

const base = {
  entity: "SMU",
  period: "Orden …",
  scope: "",
  openEnded: false,
  cancelled: false,
  firstSeen: "x",
  lastSeen: "x",
};
const s = (id: string, region: string, sectors: string[], days: string[], status: Strike["status"]): Strike => ({
  ...base,
  id,
  region,
  sectors,
  ranges: days.map((d) => [d, d] as [string, string]),
  start: days[0],
  end: days[days.length - 1],
  status,
});

test("sector: sanidad + generales, no educación", () => {
  assert.equal(isSectorStrike({ sectors: ["sanidad"] }, "sanidad"), true);
  assert.equal(isSectorStrike({ sectors: ["general"] }, "sanidad"), true);
  assert.equal(isSectorStrike({ sectors: ["educacion"] }, "sanidad"), false);
  assert.equal(isSectorStrike({ sectors: ["educacion"] }, "educacion"), true);
});

test("periodLabel en español", () => {
  assert.equal(periodLabel(["2026-12-09", "2026-12-10"], 2026), "9 y 10 de diciembre");
  assert.equal(periodLabel(["2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"], 2026), "del 9 al 12 de diciembre");
  assert.equal(periodLabel(["2026-11-30", "2026-12-01", "2026-12-02"], 2026), "del 30 de noviembre al 2 de diciembre");
  assert.equal(periodLabel(["2026-12-10", "2026-12-16", "2026-12-18"], 2026), "10 de diciembre, 16 de diciembre y 18 de diciembre");
  assert.equal(periodLabel(["2027-01-12"], 2026), "12 de enero de 2027");
});

test("vista y agrupación por comunidad", () => {
  const file = {
    source: "",
    sourceName: "",
    updatedAt: "2026-12-09T08:00:00Z",
    items: [
      s("a", "Comunidad de Madrid", ["sanidad"], ["2026-12-15"], "pre-aviso"),
      s("b", "Comunidad de Madrid", ["sanidad"], ["2026-12-15"], "pre-aviso"),
      s("c", "Andalucía", ["sanidad"], ["2026-12-15"], "pre-aviso"),
      s("d", "Estado", ["educacion"], ["2026-12-15"], "pre-aviso"),
      s("e", "Estado", ["general"], ["2026-11-11"], "decorreu"),
    ],
  };
  const view = buildStrikesView(file, "2026-12-09", "sanidad");
  assert.deepEqual(view.upcoming.map((x) => x.id), ["c", "a", "b"]);
  assert.deepEqual(view.recent.map((x) => x.id), ["e"]);
  assert.equal(groupStrikes(view.upcoming).length, 2);
});
