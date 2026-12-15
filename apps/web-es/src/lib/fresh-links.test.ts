/** Ejecutar: node --test src/lib/fresh-links.test.ts (Node 24). */
import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-ignore -- node --test necesita la extensión; el tsconfig de Next no la acepta
import { pickFreshLinks } from "./fresh-links.ts";

const pool = Array.from({ length: 20 }, (_, i) => ({
  slug: `nueva-${i}`,
  profession: i % 4 === 0 ? "Fisioterapia" : "Enfermería",
}));

test("nunca enlaza a la propia ficha ni a las ya enlazadas", () => {
  const out = pickFreshLinks({ slug: "nueva-3", profession: "Enfermería" }, pool, {
    exclude: ["nueva-5", "nueva-6"],
  });
  const slugs = out.map((j) => j.slug);
  assert.equal(slugs.length, 6);
  assert.ok(!slugs.includes("nueva-3"));
  assert.ok(!slugs.includes("nueva-5") && !slugs.includes("nueva-6"));
  assert.equal(new Set(slugs).size, slugs.length);
});

test("primero hasta 3 de la misma profesión", () => {
  const out = pickFreshLinks({ slug: "antigua", profession: "Fisioterapia" }, pool);
  assert.deepEqual(
    out.slice(0, 3).map((j) => j.profession),
    ["Fisioterapia", "Fisioterapia", "Fisioterapia"],
  );
});

test("estable para la misma ficha y distinto entre fichas", () => {
  const a1 = pickFreshLinks({ slug: "ficha-a", profession: "Enfermería" }, pool).map((j) => j.slug);
  const a2 = pickFreshLinks({ slug: "ficha-a", profession: "Enfermería" }, pool).map((j) => j.slug);
  assert.deepEqual(a1, a2);
  const seen = new Set<string>();
  for (let i = 0; i < 40; i++) {
    for (const j of pickFreshLinks({ slug: `ficha-${i}`, profession: "Otra" }, pool)) seen.add(j.slug);
  }
  assert.ok(seen.size >= 15, `solo ${seen.size} ofertas nuevas enlazadas en 40 fichas`);
});

test("conjunto vacío o pequeño", () => {
  assert.deepEqual(pickFreshLinks({ slug: "x", profession: "P" }, []), []);
  assert.equal(pickFreshLinks({ slug: "x", profession: "P" }, pool.slice(0, 2)).length, 2);
});
