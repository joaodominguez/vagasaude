/**
 * Salários 2027 (25s). Correr: npx tsx --test src/lib/salary-2027.test.ts
 */
import test from "node:test";
import assert from "node:assert/strict";
import { BRAP_2026, BRAP_2027, career2027, raise2027, tru2026 } from "./salary-2027";
import { CAREERS } from "./salary-tables";

test("TRU 2026 bate com todas as tabelas por níveis do site", () => {
  for (const career of CAREERS) {
    if (career.scale === "escalao") continue;
    for (const category of career.categories) {
      for (const p of category.positions) assert.equal(tru2026(p.level), p.gross, `${career.slug} ${category.name} ${p.level}`);
    }
  }
});

test("atualização 2027: 60,52 € até ~2 631 €, 2,30% acima; BRAP 995,51 €", () => {
  assert.equal(raise2027(BRAP_2026), BRAP_2027);
  assert.equal(raise2027(1657.04), 1717.56);
  assert.equal(raise2027(3481.16), 3561.23);
});

test("enfermeiro: +2 níveis (anexo IV do DL 111/2024) — 1.ª posição nível 21, última 54", () => {
  const nurse = career2027(CAREERS.find((c) => c.slug === "enfermeiro")!)!;
  const enf = nurse.categories.find((c) => c.name === "Enfermeiro")!;
  assert.deepEqual(enf.positions.map((p) => p.level2027), [21, 25, 29, 33, 36, 39, 42, 45, 48, 51, 54]);
  assert.equal(enf.positions[0].estimate2027, raise2027(1762.31));
  const esp = nurse.categories.find((c) => c.name === "Enfermeiro especialista")!;
  assert.deepEqual(esp.positions.map((p) => p.level2027), [26, 30, 33, 36, 39, 42, 45, 48, 51, 54]);
  const ges = nurse.categories.find((c) => c.name === "Enfermeiro gestor")!;
  assert.deepEqual(ges.positions.map((p) => p.level2027), [40, 44, 48, 52, 55, 58, 60]);
  assert.equal(nurse.sources.length, 2);
});

test("outras carreiras: mesmo nível, só a atualização; escalões sem estimativa", () => {
  const med = career2027(CAREERS.find((c) => c.slug === "medico")!)!;
  assert.equal(med.levelShift, 0);
  assert.equal(med.categories[0].positions[0].estimate2027, raise2027(med.categories[0].positions[0].gross2026));
  assert.equal(career2027(CAREERS.find((c) => c.slug === "nutricionista")!), null);
});
