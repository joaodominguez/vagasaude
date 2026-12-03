/** Correr: node --test src/lib/employment-type.test.ts (Node 24). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { mapEmploymentType } from "./employment-type";
import { jsonLdSalary } from "./jsonld-salary";

test("contrato da fonte", () => {
  assert.deepEqual(mapEmploymentType("Termo certo · A tempo completo"), ["TEMPORARY", "FULL_TIME"]);
  assert.equal(mapEmploymentType("Contrato de trabalho por tempo indeterminado/Contrato de trabalho sem termo"), "FULL_TIME");
  assert.equal(mapEmploymentType("Tempo parcial"), "PART_TIME");
  assert.equal(mapEmploymentType("Prestação de serviços"), "CONTRACTOR");
  assert.equal(mapEmploymentType("Estágio profissional"), "INTERN");
});
test("ambíguo: sem sinal", () => {
  assert.equal(mapEmploymentType("Contrato"), undefined);
  assert.equal(mapEmploymentType("A definir"), undefined);
  assert.equal(mapEmploymentType("Turnos"), undefined);
  assert.equal(mapEmploymentType(null), undefined);
});
test("título e descrição quando o contrato não diz", () => {
  assert.equal(mapEmploymentType({ contract: "Contrato", description: "Horário de 12 horas semanais." }), "PART_TIME");
  assert.equal(mapEmploymentType({ title: "Enfermeiro (tempo parcial)" }), "PART_TIME");
});
test("baseSalary: só com período explícito", () => {
  assert.deepEqual(jsonLdSalary("1230 €/mês"), { currency: "EUR", unitText: "MONTH", value: 1230 });
  assert.deepEqual(jsonLdSalary("De 25.000€ a 35.000€ (base anual)"), { currency: "EUR", unitText: "YEAR", minValue: 25000, maxValue: 35000 });
  assert.deepEqual(jsonLdSalary("25.690€ – 28.980€ (base anual)"), { currency: "EUR", unitText: "YEAR", minValue: 25690, maxValue: 28980 });
  assert.deepEqual(jsonLdSalary("1.500 €"), { currency: "EUR", unitText: "MONTH", value: 1500 });
  assert.deepEqual(jsonLdSalary("950 € a 1.200 €"), { currency: "EUR", unitText: "MONTH", minValue: 950, maxValue: 1200 });
  assert.equal(jsonLdSalary("46.641€"), null);
  assert.equal(jsonLdSalary("1.ª posição remuneratória - nível 15 da TRU"), null);
  assert.equal(jsonLdSalary("1230 €/mês + 200 € subsídio"), null);
  assert.equal(jsonLdSalary("60 €/mês"), null);
});
