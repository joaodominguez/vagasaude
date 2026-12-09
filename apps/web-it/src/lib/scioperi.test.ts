import assert from "node:assert/strict";
import test from "node:test";
import { buildStrikesView, groupStrikes, isSectorStrike, periodLabel, type Strike, type StrikesFile } from "./scioperi";

function strike(p: Partial<Strike>): Strike {
  return {
    id: p.id ?? "x", entity: "SIGLA", unions: ["SIGLA"], period: "", scope: "", area: "", areas: [], kind: "singolocomparto",
    ranges: [["2026-12-18", "2026-12-18"]], start: "2026-12-18", end: "2026-12-18", openEnded: false, cancelled: false,
    note: null, status: "pre-aviso", firstSeen: "", lastSeen: "", goneAt: null, ...p,
  };
}

test("scuola: comparto Istruzione con personale della scuola; fuori università da sola; generali dentro", () => {
  assert.equal(isSectorStrike(strike({ areas: ["ISTRUZIONE RICERCA"], scope: "Personale docente e ATA" }), "scuola"), true);
  assert.equal(
    isSectorStrike(strike({ areas: ["ISTRUZIONE RICERCA"], period: "Sciopero del personale tecnico amministrativo delle Università" }), "scuola"),
    false,
  );
  assert.equal(isSectorStrike(strike({ areas: ["ISTRUZIONE RICERCA", "SANITA'"], scope: "Tutto Il Personale" }), "scuola"), true);
  assert.equal(isSectorStrike(strike({ areas: ["CORPO NAZIONALE DEI VIGILI DEL FUOCO"] }), "scuola"), false);
});

test("sanità: solo con il comparto SANITA'", () => {
  assert.equal(isSectorStrike(strike({ areas: ["SANITA'"] }), "sanita"), true);
  assert.equal(isSectorStrike(strike({ areas: ["ISTRUZIONE RICERCA"], scope: "docenti" }), "sanita"), false);
});

test("vista: prossimi, recenti e revocati; stesse date in una scheda", () => {
  const file: StrikesFile = {
    source: "", sourceName: "", updatedAt: "2026-12-09T09:00:00Z",
    items: [
      strike({ id: "a", areas: ["ISTRUZIONE RICERCA"], scope: "docenti" }),
      strike({ id: "b", entity: "ALTRA", areas: ["ISTRUZIONE RICERCA"], scope: "ATA" }),
      strike({ id: "c", areas: ["ISTRUZIONE RICERCA"], scope: "docenti", status: "decorreu", ranges: [["2026-11-20", "2026-11-20"]], start: "2026-11-20", end: "2026-11-20" }),
      strike({ id: "d", areas: ["ISTRUZIONE RICERCA"], scope: "docenti", status: "desconvocada", cancelled: true }),
    ],
  };
  const view = buildStrikesView(file, "2026-12-09", "scuola");
  assert.deepEqual(view.upcoming.map((s) => s.id).sort(), ["a", "b"]);
  assert.deepEqual(view.recent.map((s) => s.id), ["c"]);
  assert.deepEqual(view.cancelled.map((s) => s.id), ["d"]);
  const groups = groupStrikes(view.upcoming);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].items.length, 2);
});

test("periodi in italiano", () => {
  assert.equal(periodLabel(["2026-12-18"], 2026), "18 dicembre");
  assert.equal(periodLabel(["2026-01-12", "2026-01-13"], 2026), "12 e 13 gennaio");
  assert.equal(periodLabel(["2026-05-22", "2026-05-23", "2026-05-24"], 2026), "dal 22 maggio al 24 maggio");
  assert.equal(periodLabel(["2027-01-01"], 2026), "1° gennaio 2027");
});
