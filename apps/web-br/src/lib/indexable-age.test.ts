import assert from "node:assert/strict";
import test from "node:test";
import { isIndexableJob, isSitemapJob } from "./indexable";

const NOW = Date.parse("2026-12-04T12:00:00Z");
const DAY = 86_400_000;
const base = { title: "Técnico de Enfermagem", profession: "Enfermagem" };
const iso = (ms: number) => new Date(ms).toISOString();

test("vaga com mais de 90 dias ainda vista na fonte continua indexável e no sitemap", () => {
  const job = { ...base, publishedAt: iso(NOW - 200 * DAY), lastSeenAt: iso(NOW - 2 * 3_600_000) };
  assert.equal(isIndexableJob(job, NOW), true);
  assert.equal(isSitemapJob(job, NOW), true);
});

test("vaga com mais de 90 dias que já não aparece na fonte sai do Google", () => {
  const job = { ...base, publishedAt: iso(NOW - 200 * DAY), lastSeenAt: iso(NOW - 5 * DAY) };
  assert.equal(isIndexableJob(job, NOW), false);
  assert.equal(isSitemapJob(job, NOW), false);
});

test("sem lastSeenAt mantém a regra antiga; vagas recentes não mudam", () => {
  assert.equal(isIndexableJob({ ...base, publishedAt: iso(NOW - 100 * DAY) }, NOW), false);
  assert.equal(isIndexableJob({ ...base, publishedAt: iso(NOW - 10 * DAY), lastSeenAt: iso(NOW - 9 * DAY) }, NOW), true);
});
