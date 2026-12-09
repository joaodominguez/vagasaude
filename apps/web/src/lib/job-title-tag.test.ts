/**
 * <title> das vagas (25t). Correr: npx tsx --test src/lib/job-title-tag.test.ts
 */
import test from "node:test";
import assert from "node:assert/strict";
import { jobTitleTag, shortCompany } from "./job-title-tag";

const job = (title: string, company: string, city: string, district = city, concelho: string | null = city) => ({
  title,
  company,
  city,
  district,
  concelho,
});

test("empresa: ULS, forma jurídica, MAIÚSCULAS, IEFP", () => {
  assert.equal(shortCompany("Unidade Local de Saúde do Alto Minho, EPE"), "ULS Alto Minho");
  assert.equal(shortCompany("Unidade Local de Saúde de Matosinhos, E.P.E."), "ULS Matosinhos");
  assert.equal(shortCompany("Matos Clinic , Lda"), "Matos Clinic");
  assert.equal(shortCompany("Smile.Up - Clínicas Dentárias"), "Smile.Up");
  assert.equal(shortCompany("Entidade anunciante (via IEFP)"), "");
});

test("CUF: «| Serviço | Unidade» e (m/f) com espaço invisível", () => {
  const t = jobTitleTag(job("Enfermeiro (m/f)​ | Cuidados Intensivos | CUF Descobertas", "CUF", "Lisboa"));
  assert.equal(t.title, "Enfermeiro (Cuidados Intensivos) em Lisboa — CUF");
});

test("cidade com a grafia do título e preposição certa", () => {
  const t = jobTitleTag(job("Médico Dentista Implantologista (M/F) - Famalicão", "Smile.Up - Clínicas Dentárias", "Famalicao", "Braga"));
  assert.equal(t.title, "Médico Dentista Implantologista em Famalicão — Smile.Up");
  assert.equal(jobTitleTag(job("Enfermeiro/a", "Misericórdia", "Porto")).title, "Enfermeiro/a no Porto — Misericórdia");
});

test("só distrito e o cargo já diz o concelho: não junta o distrito", () => {
  const t = jobTitleTag(job("Assistente Dentária Póvoa de Varzim", "Clínica Samúdio, Lda", "Porto", "Porto", null));
  assert.equal(t.title, "Assistente Dentária Póvoa de Varzim — Clínica Samúdio");
});

test("lugar genérico não entra; concurso sem o prefixo", () => {
  assert.equal(
    jobTitleTag(job("Médica e Especial Médica", "Unidade Local de Saúde do Alto Minho, EPE", "Portugal")).title,
    "Médica e Especial Médica — ULS Alto Minho",
  );
  const t = jobTitleTag(job("Procedimento concursal comum para 3 postos de trabalho de Técnico Superior de Saúde", "INSA", "Lisboa"), { bando: true });
  assert.ok(!/^Procedimento/.test(t.title), t.title);
});

test("sempre ≤ 60 e sem acabar em palavra de ligação", () => {
  const t = jobTitleTag(job("Técnico de Análises Clínicas a Tempo Parcial para Linda-a-Velha e Oeiras com horário flexível", "Affidea Saúde", "Oeiras", "Lisboa"));
  assert.ok(t.title.length <= 60, t.title);
  assert.ok(!/\s(?:de|para|e|a)…$/.test(t.title), t.title);
  assert.equal(t.absolute, true);
});
