/**
 * Texto de introdução das páginas de profissão/distrito (lib/categories). Correr: npx --no-install tsx --test src/lib/categories-intro.test.ts
 */
import test from "node:test";
import assert from "node:assert/strict";
import { buildCategoryIntro, buildCategoryStats, sectorPhrase } from "./categories";
import type { Job } from "./jobs";

const job = (company: string, sector: string, contract: string) =>
  ({ company, sector, contract, district: "Porto", profession: "Enfermagem" }) as unknown as Job;

test("siglas do setor ficam em maiúsculas", () => {
  assert.equal(sectorPhrase("IPSS"), "IPSS");
  assert.equal(sectorPhrase("Público"), "público");
  assert.equal(sectorPhrase("Setor Social IPSS"), "setor social IPSS");
});

test("intro sem entidades genéricas nem contratos «a definir», e singular certo", () => {
  const stats = buildCategoryStats([
    job("Entidade anunciante (via IEFP)", "IPSS", "A definir"),
    job("Hospital da Luz", "Privado", "Contrato sem termo"),
  ]);
  const text = buildCategoryIntro(stats, "Enfermagem", "Porto");
  assert.doesNotMatch(text, /Entidade anunciante|a definir/i);
  assert.match(text, /Hospital da Luz/);
  assert.match(text, /no setor IPSS/);
  assert.match(text, /2 ofertas ativas/);
  const one = buildCategoryIntro(buildCategoryStats([job("Hospital da Luz", "Privado", "")]), "Enfermagem", "Porto");
  assert.match(one, /1 oferta ativa:/);
});
