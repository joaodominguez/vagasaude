/** Correr: npx tsx --test src/lib/greves.test.ts */
import assert from "node:assert/strict";
import test from "node:test";
import { buildGrevesView, isHealthStrike, isLongNotice, periodLabel, scopeLabel, strikeDays, type Greve, type GrevesFile } from "./greves";

const g = (over: Partial<Greve>): Greve => ({
  id: Math.random().toString(36).slice(2), entity: "SEP", unions: ["SEP"], period: "", scope: "Setorial (Trabalhadores de Enfermagem)",
  area: "Saúde", areas: ["Saúde"], ranges: [], start: null, end: null, openEnded: false, cancelled: false,
  partialCancel: false, note: null, status: "pre-aviso", firstSeen: "", lastSeen: "", goneAt: null, confirmations: [], ...over,
});
const day = (iso: string, over: Partial<Greve> = {}) => g({ ranges: [[iso, iso]], start: iso, end: iso, ...over });

test("datas agrupadas por mês, ano só quando muda", () => {
  const ranges = ["09", "10", "11", "12", "14", "15"].map((d) => [`2026-12-${d}`, `2026-12-${d}`] as [string, string]);
  assert.equal(periodLabel({ ranges, start: "2026-12-09", openEnded: false }, 2026), "9 a 12 e 14 a 15 de dezembro");
  assert.equal(periodLabel({ ranges: [["2026-12-26", "2027-01-04"]], start: "2026-12-26", openEnded: false }, 2026), "26 de dezembro de 2026 a 4 de janeiro de 2027");
  assert.equal(periodLabel({ ranges: [["2026-03-31", "2026-03-31"]], start: "2026-03-31", openEnded: true }, 2026), "desde 31 de março, por tempo indeterminado");
});

test("saúde inclui greves gerais e exclui educação e justiça", () => {
  assert.ok(isHealthStrike({ areas: ["Todas"], scope: "Greve Geral" }));
  assert.ok(isHealthStrike({ areas: ["Saúde"], scope: "Setorial (Trabalhadores de Enfermagem)" }));
  assert.ok(!isHealthStrike({ areas: ["Educação"], scope: "Setorial (Professores)" }));
  assert.ok(!isHealthStrike({ areas: ["Justiça"], scope: "Setorial (Guarda Prisional)" }));
  assert.match(scopeLabel("Greve Geral").who, /Administração Pública/);
});

test("vista: próximas, decorridas, desconvocadas; dias nas próximas semanas", () => {
  const file: GrevesFile = {
    source: "", sourceName: "", updatedAt: "2026-12-08T10:00:00Z",
    items: [
      day("2026-12-09"), day("2026-12-10"), day("2026-12-02", { status: "decorreu" }),
      day("2026-12-11", { status: "desconvocada", cancelled: true }), day("2026-12-12", { areas: ["Justiça"], area: "Justiça" }),
    ],
  };
  const view = buildGrevesView(file, "2026-12-08");
  assert.deepEqual(view.upcoming.map((x) => x.start), ["2026-12-09", "2026-12-10"]);
  assert.deepEqual(view.recent.map((x) => x.start), ["2026-12-02"]);
  assert.deepEqual(view.cancelled.map((x) => x.start), ["2026-12-11"]);
  assert.deepEqual(strikeDays(view.upcoming, "2026-12-08"), ["2026-12-09", "2026-12-10"]);
});

test("aviso de cobertura (> 31 dias ou sem termo) conta à parte", () => {
  assert.ok(isLongNotice({ openEnded: false, start: "2027-01-01", end: "2027-12-31" }));
  assert.ok(isLongNotice({ openEnded: true, start: "2026-03-31", end: null }));
  assert.ok(!isLongNotice({ openEnded: false, start: "2026-12-09", end: "2026-12-24" }));
});
