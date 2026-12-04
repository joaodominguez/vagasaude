import assert from "node:assert/strict";
import test from "node:test";
import { formatDateES, SALARY_CHECKED_AT, SALARY_SOURCES, type SalarySource } from "./salary-tables";

test("fuentes con https y fecha (salvo la AEAT, sin fecha en el documento)", () => {
  for (const [key, source] of Object.entries(SALARY_SOURCES) as Array<[string, SalarySource]>) {
    assert.match(source.url, /^https:\/\//, key);
    if (key !== "irpf") assert.match(source.date ?? "", /^\d{4}-\d{2}-\d{2}$/, key);
  }
  assert.equal((SALARY_SOURCES.cotizacion as SalarySource).date, "2026-03-31");
});

test("fechas", () => {
  assert.equal(formatDateES("2026-01-05"), "05/01/2026");
  assert.match(SALARY_CHECKED_AT, /^\d{4}-\d{2}-\d{2}$/);
});
