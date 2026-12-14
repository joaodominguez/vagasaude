/**
 * Anunciantes anónimos do Net-Empregos. Correr: npx --no-install tsx --test src/lib/anonymous-company.test.ts
 */
import test from "node:test";
import assert from "node:assert/strict";
import { isAnonymousCompany, publicCompanyName } from "./anonymous-company";
import { companyDisplay } from "./job-display";

test("só o nome exatamente anónimo conta como anónimo", () => {
  for (const name of ["Anónimo", "anónima", "Anonimo", " ANÓNIMOS "]) assert.equal(isAnonymousCompany(name), true, name);
  for (const name of ["Clínica X, Sociedade Anónima", "Hospital Anónimo Lda", "Confidencial", "", null]) {
    assert.equal(isAnonymousCompany(name), false, String(name));
  }
});

test("rótulo público e cartão", () => {
  assert.equal(publicCompanyName("Anónimo"), "Entidade não divulgada");
  assert.equal(publicCompanyName("ULS Santa Maria"), "ULS Santa Maria");
  assert.deepEqual(companyDisplay("Anónimo"), { label: "Entidade não divulgada", generic: true });
  assert.deepEqual(companyDisplay("Confidencial"), { label: "Entidade confidencial", generic: true });
});
