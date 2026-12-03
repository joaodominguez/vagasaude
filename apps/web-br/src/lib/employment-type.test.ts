/** Correr: node --test src/lib/employment-type.test.ts (Node 24). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { mapEmploymentType } from "./employment-type";
import { jsonLdSalary } from "./jsonld-salary";

test("contrato da fonte", () => {
  assert.equal(mapEmploymentType("CLT"), "FULL_TIME");
  assert.equal(mapEmploymentType("PJ"), "CONTRACTOR");
  assert.equal(mapEmploymentType("Temporário"), "TEMPORARY");
  assert.equal(mapEmploymentType("PSS"), "TEMPORARY");
  assert.equal(mapEmploymentType("Estágio"), "INTERN");
  assert.equal(mapEmploymentType("Plantão"), "PER_DIEM");
});
test("ambíguo: sem sinal", () => {
  assert.equal(mapEmploymentType("A definir"), undefined);
  assert.equal(mapEmploymentType("Residência"), undefined);
  assert.equal(mapEmploymentType(null), undefined);
});
test("título e descrição quando o contrato não diz", () => {
  assert.equal(mapEmploymentType("A definir", "Técnico de Enfermagem", "Regime CLT, 44 horas semanais"), "FULL_TIME");
});
test("baseSalary: só com período explícito", () => {
  assert.deepEqual(jsonLdSalary("R$ 2.000,00 / mês"), { currency: "BRL", unitText: "MONTH", value: 2000 });
  assert.deepEqual(jsonLdSalary("R$ 2.128,00 – R$ 2.660,00 / mês"), { currency: "BRL", unitText: "MONTH", minValue: 2128, maxValue: 2660 });
  assert.deepEqual(jsonLdSalary("R$ 1.621,00"), { currency: "BRL", unitText: "MONTH", value: 1621 });
  assert.equal(jsonLdSalary("R$ 32.348,00"), null);
  assert.equal(jsonLdSalary("R$ 100,00 / mês"), null);
});
