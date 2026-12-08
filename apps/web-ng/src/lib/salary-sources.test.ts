import assert from "node:assert/strict";
import test from "node:test";
import { CAREERS, formatDateIT, SALARY_CHECKED_AT } from "./salary-tables";

test("ogni fonte delle tabelle ha https; le date presenti sono ISO", () => {
  for (const career of CAREERS) {
    for (const table of career.tables) {
      for (const row of table.rows) {
        assert.match(row.source.url, /^https:\/\//, row.source.label);
        if (row.source.date) assert.match(row.source.date, /^\d{4}-\d{2}-\d{2}$/, row.source.label);
      }
    }
  }
});

test("date", () => {
  assert.equal(formatDateIT("2026-02-27"), "27/02/2026");
  assert.match(SALARY_CHECKED_AT, /^\d{4}-\d{2}-\d{2}$/);
});
