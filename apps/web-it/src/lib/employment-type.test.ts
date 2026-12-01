import assert from "node:assert/strict";
import { test } from "node:test";
import { mapEmploymentType } from "./employment-type";

test("contratto della fonte", () => {
  assert.equal(mapEmploymentType({ contract: "Tempo indeterminato" }), "FULL_TIME");
  assert.equal(mapEmploymentType({ contract: "Libero professionale" }), "CONTRACTOR");
  assert.equal(mapEmploymentType({ contract: "Tirocinio", description: "collaborazione a tempo pieno" }), "INTERN");
  assert.equal(mapEmploymentType({ contract: "Part-time" }), "PART_TIME");
});

test("nessuna indicazione: undefined; «Turni» non e' un tipo", () => {
  assert.equal(mapEmploymentType({ contract: "Turni", title: "Infermiere" }), undefined);
  assert.equal(mapEmploymentType({ contract: null, title: "Dirigente medico", description: "" }), undefined);
});

test("a termine non e' full-time per via di «indeterminato» nel campo contratto", () => {
  assert.equal(mapEmploymentType({ contract: "Tempo indeterminato", title: "Avviso a tempo determinato per 10 posti" }), "TEMPORARY");
  assert.deepEqual(mapEmploymentType({ contract: "Tempo determinato", description: "posti a tempo pieno e determinato" }), ["TEMPORARY", "FULL_TIME"]);
});
