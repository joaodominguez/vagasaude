import assert from "node:assert/strict";
import test from "node:test";
import type { Job } from "./jobs";
import { relatedJobs } from "./related-jobs";

const now = new Date().toISOString();

function job(slug: string, title: string, extra: Partial<Job> = {}): Job {
  return {
    slug,
    title,
    company: "Hospital Teste",
    profession: "Enfermagem",
    district: "São Paulo",
    city: "São Paulo",
    sector: "Privado",
    publishedAt: now,
    lastSeenAt: now,
    ...extra,
  } as Job;
}

test("vagas semelhantes: as indexáveis vêm antes das noindex, mesmo com pontuação menor", () => {
  const target = job("alvo", "Enfermeiro UTI adulto");
  // Banco de talentos = noindex (lib/indexable.ts), com o título mais parecido (pontuação mais alta).
  const talentPool = job("banco", "Enfermeiro UTI adulto banco de talentos");
  const indexable = job("ok", "Enfermeiro pronto atendimento");
  const related = relatedJobs(target, [target, talentPool, indexable]);
  assert.deepEqual(
    related.map((j) => j.slug),
    ["ok", "banco"],
  );
});

test("vagas semelhantes: as noindex completam a lista quando faltam indexáveis", () => {
  const target = job("alvo", "Enfermeiro UTI");
  const jobs = [target, ...Array.from({ length: 8 }, (_, i) => job(`banco-${i}`, `Enfermeiro banco de talentos ${i}`))];
  assert.equal(relatedJobs(target, jobs).length, 6);
});

test("vagas semelhantes: com indexáveis suficientes não entra nenhuma noindex", () => {
  const target = job("alvo", "Enfermeiro UTI");
  const jobs = [
    target,
    ...Array.from({ length: 3 }, (_, i) => job(`banco-${i}`, `Enfermeiro UTI banco de talentos ${i}`)),
    ...Array.from({ length: 7 }, (_, i) => job(`ok-${i}`, `Enfermeiro ${i}`)),
  ];
  const related = relatedJobs(target, jobs);
  assert.equal(related.length, 6);
  assert.ok(related.every((j) => j.slug.startsWith("ok-")));
});
