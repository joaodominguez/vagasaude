/** Correr: node --test src/lib/job-title-tag.test.ts (Node 24). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { jobTitleTag } from "./job-title-tag";

test("títulos: MAIÚSCULAS limpas, cidade e empresa, ≤ 60", () => {
  const t = jobTitleTag({ title: "AUXILIAR DE ENFERMAGEM - IMAGEM", company: "Seconci-SP", city: "São Paulo", district: "São Paulo" });
  assert.ok(t.title.length <= 60, t.title);
  assert.ok(!/AUXILIAR DE ENFERMAGEM/.test(t.title), t.title);
  assert.match(t.title, /São Paulo/);
});
test("títulos: «no Rio de Janeiro» e marca só se couber", () => {
  const t = jobTitleTag({ title: "Enfermeiro", company: "Rede D'Or", city: "Rio de Janeiro", district: "Rio de Janeiro" });
  assert.equal(t.title, "Enfermeiro no Rio de Janeiro — Rede D'Or");
  assert.equal(t.absolute, false);
});
test("títulos: muito longo → sem empresa ou cortado, sempre ≤ 60", () => {
  const t = jobTitleTag({
    title: "Pessoa Farmacêutica Ferista - Fátima e região metropolitana com disponibilidade para plantões",
    company: "Pague Menos / Extrafarma",
    city: "Fortaleza",
    district: "Ceará",
  });
  assert.ok(t.title.length <= 60, t.title);
  assert.equal(t.absolute, true);
});
