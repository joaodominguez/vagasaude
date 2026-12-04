import assert from "node:assert/strict";
import test from "node:test";
import { formatDateBR, OFFICIAL_TABLES, SALARY_CHECKED_AT, SOURCES } from "./salary-tables";

test("cada fonte das tabelas oficiais tem link https e data de publicação", () => {
  for (const tables of Object.values(OFFICIAL_TABLES)) {
    for (const table of tables) {
      for (const row of table.rows) {
        assert.match(row.source.url, /^https:\/\//);
        assert.match((row.source as { date?: string }).date ?? "", /^\d{4}-\d{2}-\d{2}$/, row.source.label);
      }
    }
  }
  assert.equal(SOURCES.inss.date, "2026-01-09");
});

test("datas", () => {
  assert.equal(formatDateBR("2025-12-23"), "23/12/2025");
  assert.match(SALARY_CHECKED_AT, /^\d{4}-\d{2}-\d{2}$/);
});
