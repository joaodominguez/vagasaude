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
test("baseSalary: solo con período explícito, en MXN", () => {
  assert.deepEqual(jsonLdSalary("Desde $12,500 MXN mensuales"), { currency: "MXN", unitText: "MONTH", minValue: 12500 });
  assert.deepEqual(jsonLdSalary("De $250,000 a $350,000 anuales"), { currency: "MXN", unitText: "YEAR", minValue: 250000, maxValue: 350000 });
  assert.equal(jsonLdSalary("$12,500"), null);
  assert.equal(jsonLdSalary("Desde $100 mensuales"), null);
});
