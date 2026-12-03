/** Correr: node --test src/lib/employment-type.test.ts (Node 24). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { mapEmploymentType } from "./employment-type";
import { jsonLdSalary } from "./jsonld-salary";

test("contrato de la fuente", () => {
  assert.equal(mapEmploymentType("Indefinido"), "FULL_TIME");
  assert.equal(mapEmploymentType("Jornada completa"), "FULL_TIME");
  assert.equal(mapEmploymentType("Media jornada"), "PART_TIME");
  assert.equal(mapEmploymentType("Temporal"), "TEMPORARY");
  assert.equal(mapEmploymentType("Autónomo"), "CONTRACTOR");
});
test("ambiguo: sin señal", () => {
  assert.equal(mapEmploymentType("Turnos"), undefined);
  assert.equal(mapEmploymentType("Contrato"), undefined);
  assert.equal(mapEmploymentType({ contract: "Contrato", title: "Enfermero/a", description: "Buscamos enfermero temporal en el lóbulo" }), undefined);
});
test("título y descripción cuando el contrato no dice", () => {
  assert.equal(mapEmploymentType({ contract: "Turnos", description: "Contrato indefinido, jornada completa" }), "FULL_TIME");
});
test("baseSalary: solo con período explícito", () => {
  assert.deepEqual(jsonLdSalary("Desde 1221 € brutos/mes"), { currency: "EUR", unitText: "MONTH", minValue: 1221 });
  assert.deepEqual(jsonLdSalary("De 25.000€ a 35.000€ brutos/año"), { currency: "EUR", unitText: "YEAR", minValue: 25000, maxValue: 35000 });
  assert.equal(jsonLdSalary("1.500 €"), null);
  assert.equal(jsonLdSalary("Desde 100 € brutos/mes"), null);
});
