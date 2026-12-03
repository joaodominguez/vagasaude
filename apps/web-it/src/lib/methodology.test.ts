/** Correr: node --test src/lib/methodology.test.ts (Node 24). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { sourceGroups } from "./methodology";

const S = [
  { id: "inpa", name: "inPA - Portale del Reclutamento", shortName: "inPA", url: "https://www.inpa.gov.it/", sector: "Pubblico" },
  { id: "humanitas", name: "Humanitas", shortName: "Humanitas", url: "https://humanitas.it/", sector: "Privato" },
  { id: "randstad", name: "Randstad Healthcare", shortName: "Randstad", url: "https://randstad.it/", sector: "Privato" },
  { id: "vuota", name: "Senza offerte", shortName: "Vuota", url: "https://x/", sector: "Pubblico" },
];
test("L2: gruppi per tipo con conteggi reali, senza fonti vuote", () => {
  const jobs = [{ source: "inpa" }, { source: "inpa" }, { source: "humanitas" }, { source: "randstad" }, { source: "ignota" }];
  const g = sourceGroups(jobs, S);
  assert.deepEqual(g.map((x) => [x.kind, x.total, x.items.map((i) => i.id)]), [
    ["pubblico", 2, ["inpa"]],
    ["privato", 1, ["humanitas"]],
    ["agenzia", 1, ["randstad"]],
  ]);
});
