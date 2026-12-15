/** Eseguire: node --test src/lib/fresh-links.test.ts (Node 24). */
import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-ignore -- node --test richiede l'estensione; il tsconfig di Next non la accetta
import { pickFreshLinks } from "./fresh-links.ts";

const pool = Array.from({ length: 20 }, (_, i) => ({
  slug: `nova-${i}`,
  profession: i % 4 === 0 ? "Infermiere" : "Medico",
}));

test("mai la scheda stessa né quelle già linkate", () => {
  const out = pickFreshLinks({ slug: "nova-3", profession: "Medico" }, pool, {
    exclude: ["nova-5", "nova-6"],
  });
  const slugs = out.map((j) => j.slug);
  assert.equal(slugs.length, 6);
  assert.ok(!slugs.includes("nova-3"));
  assert.ok(!slugs.includes("nova-5") && !slugs.includes("nova-6"));
  assert.equal(new Set(slugs).size, slugs.length);
});

test("prima fino a 3 della stessa professione", () => {
  const out = pickFreshLinks({ slug: "antiga", profession: "Infermiere" }, pool);
  assert.deepEqual(
    out.slice(0, 3).map((j) => j.profession),
    ["Infermiere", "Infermiere", "Infermiere"],
  );
});

test("stabile per la stessa scheda e diverso tra schede", () => {
  const a1 = pickFreshLinks({ slug: "ficha-a", profession: "Medico" }, pool).map((j) => j.slug);
  const a2 = pickFreshLinks({ slug: "ficha-a", profession: "Medico" }, pool).map((j) => j.slug);
  assert.deepEqual(a1, a2);
  const seen = new Set<string>();
  for (let i = 0; i < 40; i++) {
    for (const j of pickFreshLinks({ slug: `ficha-${i}`, profession: "Altro" }, pool)) seen.add(j.slug);
  }
  assert.ok(seen.size >= 15, `solo ${seen.size} offerte nuove linkate in 40 schede`);
});

test("insieme vuoto o piccolo", () => {
  assert.deepEqual(pickFreshLinks({ slug: "x", profession: "P" }, []), []);
  assert.equal(pickFreshLinks({ slug: "x", profession: "P" }, pool.slice(0, 2)).length, 2);
});
