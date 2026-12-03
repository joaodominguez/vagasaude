/** Correr: node --test src/lib/career-guides.test.ts (Node 24). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { CAREER_GUIDES, computeGuideStats, guideForProfession, guideForRole, type GuideContext } from "./career-guides";

const jobs = [
  { title: "Técnico de Enfermagem", district: "São Paulo", city: "São Paulo", company: "Hapvida" },
  { title: "Técnico(a) de enfermagem UTI", district: "São Paulo", city: "Campinas", company: "Rede D'Or" },
  { title: "Técnico de enfermagem", district: "Rio de Janeiro", city: "Rio de Janeiro", company: "Empresa anunciante" },
  { title: "Enfermeiro", district: "Bahia", city: "Salvador", company: "Hapvida" },
];
const isTech = (t: string) => /tecnic[oa].{0,8}enferm/.test(t.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase());

test("E14b: números das vagas por profissão (estados, cidades, empregadores sem anónimos)", () => {
  const s = computeGuideStats(jobs, isTech);
  assert.equal(s.count, 3);
  assert.deepEqual(s.states[0], { label: "São Paulo", count: 2 });
  assert.deepEqual(s.cities.map((c) => c.label), ["Campinas"]);
  assert.deepEqual(s.employers.map((e) => e.label).sort(), ["Hapvida", "Rede D'Or"]);
});

test("E14b: os 5 guias têm conteúdo, FAQ e ligação à profissão/função", () => {
  assert.equal(CAREER_GUIDES.length, 5);
  const ctx: GuideContext = {
    count: 12,
    states: [{ label: "São Paulo", count: 8, href: "/vagas/x/sao-paulo" }],
    cities: [{ label: "Campinas", count: 3 }],
    employers: [{ label: "Hapvida", count: 4 }],
    jobsHref: "/vagas/x",
    salaryHref: "/salarios/x",
    salary: { count: 20, median: 3000, p25: 2500, p75: 3500 },
    technicianCount: 40,
  };
  for (const g of CAREER_GUIDES) {
    const words = g.sections(ctx).flatMap((s) => s.paragraphs).join(" ").split(/\s+/).length;
    assert.ok(words >= 300, `${g.slug}: ${words} palavras`);
    assert.ok(g.faq(ctx).length >= 4);
    assert.ok(g.title.length <= 70, g.title);
    assert.equal(guideForProfession(g.profession), g);
    assert.equal(guideForRole(g.roleSlug), g);
  }
});
