/** Correr: node --test src/lib/employers.test.ts (Node 24). */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  contractMix,
  trabalheConoscoFaqExtra,
  trabalheConoscoHeading,
  trabalheConoscoSummary,
  trabalheConoscoTitle,
} from "./employers";

test("E14c: title ≤ 60 com ou sem a marca do site", () => {
  assert.deepEqual(trabalheConoscoTitle("Dasa", 399, "VagaSaúde"), {
    title: "Vagas Dasa — trabalhe conosco: 399 vagas abertas",
    absolute: false,
  });
  const long = trabalheConoscoTitle("Sírio-Libanês (IRSSL)", 157, "VagaSaúde");
  assert.equal(long.title, "Vagas Sírio-Libanês (IRSSL) — trabalhe conosco (157)");
  assert.ok(long.absolute && long.title.length <= 60);
  assert.equal(trabalheConoscoHeading("Hapvida", 1), "Vagas Hapvida — trabalhe conosco: 1 vaga aberta");
});

test("E14c: contratos só os reconhecidos", () => {
  assert.deepEqual(contractMix([{ contract: "CLT" }, { contract: "CLT" }, { contract: "PJ" }, { contract: "" }, { contract: "Concurso" }]), [
    { label: "CLT", count: 2 },
    { label: "PJ", count: 1 },
  ]);
});

test("E14c: resumo e pergunta extra a partir dos dados", () => {
  const stats = {
    count: 10,
    professions: [{ label: "Técnico de Enfermagem", count: 6 }, { label: "Enfermagem", count: 4 }],
    cities: [{ label: "São Paulo", count: 7 }, { label: "Campinas", count: 3 }],
    salaries: [{ profession: "Técnico de Enfermagem", samples: 3, min: 2000, max: 2600, median: 2300 }],
  };
  const lines = trabalheConoscoSummary("Hapvida", stats, [{ label: "CLT", count: 8 }]);
  assert.equal(lines[0], "Cargos com mais vagas abertas na Hapvida: Técnico de Enfermagem (6), Enfermagem (4).");
  assert.equal(lines[1], "Cidades com mais vagas: São Paulo (7), Campinas (3).");
  assert.equal(lines[2], "Tipo de contrato indicado: CLT (8); 2 vagas não informam o regime.");
  assert.match(lines[3], /Nas 3 vagas que publicam salário, os valores vão de R\$\s?2\.000 a R\$\s?2\.600 por mês\./);
  const extra = trabalheConoscoFaqExtra("Hapvida", stats);
  assert.equal(extra?.q, "A Hapvida tem vagas na área de Técnico de Enfermagem?");
  assert.match(extra?.a ?? "", /^Sim\. Hoje há 6 vagas abertas da Hapvida na área de Técnico de Enfermagem, sobretudo em São Paulo e Campinas\./);
});

test("E14c: artigo da marca e sem «Outros» nos cargos", async () => {
  const { emBrand, deBrand, artBrand, trabalheConoscoSummary } = await import("./employers");
  assert.equal(emBrand("Fleury"), "no Fleury");
  assert.equal(emBrand("Hapvida"), "na Hapvida");
  assert.equal(deBrand("Mater Dei"), "do Mater Dei");
  assert.equal(artBrand("Sírio-Libanês (IRSSL)"), "O Sírio-Libanês (IRSSL)");
  const out = trabalheConoscoSummary(
    "Fleury",
    { count: 10, professions: [{ label: "Outros", count: 6 }, { label: "Enfermagem", count: 4 }], cities: [], salaries: [] },
    [],
  );
  assert.equal(out[0], "Cargos com mais vagas abertas no Fleury: Enfermagem (4).");
});
