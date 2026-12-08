/** Correr: node --test src/lib/methodology.test.ts (Node 24). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { sourceGroups } from "./methodology";

const S = [
  { id: "inpa", name: "inPA - Portale del Reclutamento", shortName: "inPA", url: "https://www.inpa.gov.it/", sector: "Public" },
  { id: "humanitas", name: "Humanitas", shortName: "Humanitas", url: "https://humanitas.it/", sector: "Private" },
  { id: "randstad", name: "Randstad Healthcare", shortName: "Randstad", url: "https://randstad.it/", sector: "Private" },
  { id: "vuota", name: "Senza offerte", shortName: "Vuota", url: "https://x/", sector: "Public" },
];
test("L2: gruppi per tipo con conteggi reali, senza fonti vuote", () => {
  const jobs = [{ source: "inpa" }, { source: "inpa" }, { source: "humanitas" }, { source: "randstad" }, { source: "ignota" }];
  const g = sourceGroups(jobs, S);
  assert.deepEqual(g.map((x) => [x.kind, x.total, x.items.map((i) => i.id)]), [
    ["public", 2, ["inpa"]],
    ["private", 1, ["humanitas"]],
    ["agenzia", 1, ["randstad"]],
  ]);
});
