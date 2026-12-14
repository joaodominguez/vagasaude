/** Correr: node --test src/lib/sne.test.ts (Node 24). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { mapEmploymentType } from "./employment-type";
import { sneMetaTitle, sneOfferSentence, sneRoleTitle } from "./sne";

test("C3: ocupación CNO en plural → puesto", () => {
  assert.equal(sneRoleTitle("Enfermeros de cuidados generales — Las Tres Villas"), "Enfermero/a de cuidados generales");
  assert.equal(sneRoleTitle("Fisioterapeutas, en general — El Ejido"), "Fisioterapeuta");
  assert.equal(sneRoleTitle("Auxiliares de enfermería — Coin"), "Auxiliar de enfermería");
  assert.equal(sneRoleTitle("Auxiliares de enfermería de geriatría — Coin"), "Auxiliar de enfermería de geriatría");
  assert.equal(sneRoleTitle("Médicos, medicina general — Loja"), "Médico/a de medicina general");
  assert.equal(sneRoleTitle("Farmacéuticos, en general — Jaén"), "Farmacéutico/a");
  assert.equal(sneRoleTitle("Psicólogos sanitarios generales — Sevilla"), "Psicólogo/a sanitario/a general");
  assert.equal(
    sneRoleTitle("Enfermeros especialistas en enfermería geriátrica — Almería"),
    "Enfermero/a especialista en enfermería geriátrica",
  );
});

test("C3: títulos que ya son un puesto no cambian (solo se quita la ciudad)", () => {
  assert.equal(sneRoleTitle("Fisioterapeuta — Loja"), "Fisioterapeuta");
  assert.equal(sneRoleTitle("Enfermero/a — Málaga"), "Enfermero/a");
  assert.equal(sneRoleTitle("Terapeuta ocupacional — Granada"), "Terapeuta ocupacional");
  assert.equal(sneRoleTitle("Gerocultor/a"), "Gerocultor/a");
});

test("C3: <title> y employmentType desde la frase de condiciones", () => {
  assert.equal(sneMetaTitle({ title: "Fisioterapeutas, en general — El Ejido", city: "El Ejido" }), "Fisioterapeuta en El Ejido (vacante vía SNE)");
  const d =
    "Ocupación: X\n\nSe vacante puesto. Se ofrece contrato laboral indefinido, a jornada parcial tarde (jornada diaria de 4 horas), horario 17:00 - 21:00 y salario de 1.829 euros/mes.\n\nRequisitos:";
  const offer = sneOfferSentence(d);
  assert.ok(offer?.endsWith("euros/mes."));
  assert.equal(mapEmploymentType({ contract: offer }), "PART_TIME");
  assert.deepEqual(mapEmploymentType({ contract: sneOfferSentence("Se ofrece contrato laboral temporal, a jornada completa.") }), ["TEMPORARY", "FULL_TIME"]);
  assert.equal(sneOfferSentence("Sin condiciones"), null);
});
