/** Correr: node --test src/lib/methodology.test.ts (Node 24). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { EXTRA_SOURCES, sourceGroups } from "./methodology";

const S = [
  { id: "pub", name: "Público", shortName: "P", url: "https://p/", sector: "Público" },
  { id: "priv", name: "Privado", shortName: "R", url: "https://r/", sector: "Privado" },
  { id: "vazia", name: "Sem vagas", shortName: "V", url: "https://v/", sector: "Privado" },
];
test("L2: grupos por tipo com contagens reais, sem fontes vazias", () => {
  const jobs = [{ source: "priv" }, { source: "priv" }, { source: "pub" }, { source: "?" }];
  const groups = sourceGroups(jobs, S);
  assert.deepEqual(groups.map((g) => [g.kind, g.total]), [["publico", 1], ["empregador", 2]]);
  assert.ok(groups.every((g) => g.items.every((i) => i.count > 0)));
});
test("L2: as fontes extra contam quando têm vagas", () => {
  const extra = EXTRA_SOURCES[0];
  if (!extra) return; // México: todavía no hay fuentes extra
  const groups = sourceGroups([{ source: extra.id }], S);
  assert.equal(groups.reduce((n, g) => n + g.items.length, 0), 1);
  assert.match(extra.url, /^https:\/\//);
});
