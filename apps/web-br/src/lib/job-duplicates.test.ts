/** Correr: node --test src/lib/job-duplicates.test.ts (Node 24). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { computeDuplicateSlugs } from "./job-duplicates";

const base = { profession: "Enfermagem", publishedAt: new Date().toISOString() };
test("J6: fica a vaga da cidade com mais vagas; as cópias saem", () => {
  const jobs = [
    { ...base, slug: "a-sp", title: "Técnico de Enfermagem", company: "Hapvida", city: "São Paulo" },
    { ...base, slug: "a-camp", title: "Técnico de enfermagem", company: "HAPVIDA", city: "Campinas" },
    { ...base, slug: "b-sp", title: "Enfermeiro UTI", company: "Rede D'Or", city: "São Paulo" },
    { ...base, slug: "c-rj", title: "Enfermeiro UTI", company: "Einstein", city: "Rio de Janeiro" },
  ];
  assert.deepEqual([...computeDuplicateSlugs(jobs)], ["a-camp"]);
});
test("J6: vagas sem cópia não mudam", () => {
  assert.equal(computeDuplicateSlugs([{ ...base, slug: "x", title: "Farmacêutico", company: "Raia", city: "Recife" }]).size, 0);
});
