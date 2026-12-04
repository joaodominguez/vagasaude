import assert from "node:assert/strict";
import test from "node:test";
import { formatSourceDate, SALARY_CHECKED_AT, SALARY_SOURCES, TABLE_SOURCES } from "./salary-tables";

test("fontes com https e data; o índice 1 é a retenção de IRS (usado pelo simulador)", () => {
  for (const source of [...SALARY_SOURCES, ...TABLE_SOURCES]) {
    assert.match(source.url, /^https:\/\//);
    assert.match(source.date ?? "", /^\d{4}-\d{2}-\d{2}$/, source.label);
  }
  assert.match(SALARY_SOURCES[1].label, /233-A\/2026/);
});

test("datas", () => {
  assert.equal(formatSourceDate("2026-04-10"), "10/04/2026");
  assert.match(SALARY_CHECKED_AT, /^\d{4}-\d{2}-\d{2}$/);
});
