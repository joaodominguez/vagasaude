import assert from "node:assert/strict";
import test from "node:test";
import { CAREERS, formatDateES, SALARY_CHECKED_AT, SALARY_SOURCES, type SalarySource } from "./salary-tables";

test("fuentes con https y fecha", () => {
  for (const [key, source] of Object.entries(SALARY_SOURCES) as Array<[string, SalarySource]>) {
    assert.match(source.url, /^https:\/\//, key);
    assert.match(source.date ?? "", /^\d{4}-\d{2}-\d{2}$/, key);
  }
});

test("fechas", () => {
  assert.equal(formatDateES("2026-01-05"), "05/01/2026");
  assert.match(SALARY_CHECKED_AT, /^\d{4}-\d{2}-\d{2}$/);
});

test("las cifras estimadas están marcadas y cuadran con +2,9 %", () => {
  for (const career of CAREERS) {
    for (const table of career.tables) {
      for (const r of table.rows) {
        if (r.currentEstimated) assert.ok(Math.abs(r.current / r.previous - 1.029) < 0.0015, r.service);
      }
    }
  }
});
