/** Correr: node --test src/lib/fresh-links.test.ts (Node 24). */
import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-ignore -- o node --test precisa da extensão; o tsconfig do Next não a aceita
import { pickFreshLinks } from "./fresh-links.ts";

const pool = Array.from({ length: 20 }, (_, i) => ({
  slug: `nova-${i}`,
  profession: i % 4 === 0 ? "Enfermagem" : "Medicina",
}));

test("nunca liga à própria ficha nem às já ligadas", () => {
  const out = pickFreshLinks({ slug: "nova-3", profession: "Medicina" }, pool, {
    exclude: ["nova-5", "nova-6"],
  });
  const slugs = out.map((j) => j.slug);
  assert.equal(slugs.length, 6);
  assert.ok(!slugs.includes("nova-3"));
  assert.ok(!slugs.includes("nova-5") && !slugs.includes("nova-6"));
  assert.equal(new Set(slugs).size, slugs.length);
});

test("primeiro até 3 da mesma profissão", () => {
  const out = pickFreshLinks({ slug: "antiga", profession: "Enfermagem" }, pool);
  assert.deepEqual(
    out.slice(0, 3).map((j) => j.profession),
    ["Enfermagem", "Enfermagem", "Enfermagem"],
  );
});

test("estável para a mesma ficha e diferente entre fichas", () => {
  const a1 = pickFreshLinks({ slug: "ficha-a", profession: "Medicina" }, pool).map((j) => j.slug);
  const a2 = pickFreshLinks({ slug: "ficha-a", profession: "Medicina" }, pool).map((j) => j.slug);
  assert.deepEqual(a1, a2);
  const seen = new Set<string>();
  for (let i = 0; i < 40; i++) {
    for (const j of pickFreshLinks({ slug: `ficha-${i}`, profession: "Farmácia" }, pool)) seen.add(j.slug);
  }
  assert.ok(seen.size >= 15, `só ${seen.size} vagas novas ligadas em 40 fichas`);
});

test("conjunto vazio ou pequeno", () => {
  assert.deepEqual(pickFreshLinks({ slug: "x", profession: "P" }, []), []);
  assert.equal(pickFreshLinks({ slug: "x", profession: "P" }, pool.slice(0, 2)).length, 2);
});
