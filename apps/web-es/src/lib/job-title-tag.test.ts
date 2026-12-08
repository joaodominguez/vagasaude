/** Correr: npx tsx --test src/lib/job-title-tag.test.ts */
import assert from "node:assert/strict";
import test from "node:test";
import { jobTitleTag, shortCompany } from "./job-title-tag";

const BRAND = " | VacantesSalud";
const full = (t: { title: string; absolute: boolean }) => (t.absolute ? t.title : t.title + BRAND);

test("MAYÚSCULAS y paréntesis con la empresa: «Gerocultor/a en Oleiros — Ballesol», ≤ 60", () => {
  const t = jobTitleTag({
    title: "GEROCULTOR/A - AUXILIAR DE ENFERMERIA CENTRO RESIDENCIAL FIN DE SEMANA (BALLESOL OLEIROS)",
    company: "Ballesol",
    city: "Oleiros",
    district: "Galicia",
  });
  assert.ok(full(t).length <= 60, t.title);
  assert.ok(!/GEROCULTOR|BALLESOL/.test(t.title), t.title);
  assert.match(t.title, /Oleiros/);
});

test("intermediario no es empresa: «Oferta vía …» y «Empresa anunciante» fuera", () => {
  assert.equal(shortCompany("Oferta vía Consejo General de Colegios Farmacéuticos"), "");
  assert.equal(shortCompany("Empresa anunciante (vía Sistema Nacional de Empleo)"), "");
  const t = jobTitleTag({ title: "Farmacéutico/a - Madrid", company: "Oferta vía Consejo General de Colegios Farmacéuticos", city: "Madrid", district: "Comunidad de Madrid" });
  assert.equal(full(t), "Farmacéutico/a en Madrid | VacantesSalud");
});

test("sigla de la empresa y marca solo si cabe", () => {
  assert.equal(shortCompany("Servicio Gallego de Salud (Sergas)"), "Sergas");
  const t = jobTitleTag({ title: "Trabajador/a Social", company: "Amavir", city: "Madrid", district: "Comunidad de Madrid" });
  assert.equal(full(t), "Trabajador/a Social en Madrid — Amavir | VacantesSalud");
});

test("referencias internas y SNE", () => {
  const t = jobTitleTag({
    title: "Gerocultor/a-certificado profesionalidad -auxiliar ref.:(7938) — Gijón",
    company: "Empresa anunciante (vía Sistema Nacional de Empleo)",
    city: "Gijón",
    district: "Asturias",
    source: "sne",
  });
  assert.ok(!/ref/i.test(t.title), t.title);
  assert.ok(full(t).length <= 60, t.title);
});

test("muy largo → corte limpio, sin conector ni guion al final", () => {
  const t = jobTitleTag({
    title: "Auxiliar de Ayuda a Domicilio para Zona Centro - Los Gladiolos (Santa Cruz de Tenerife)",
    company: "Clece",
    city: "Santa Cruz de Tenerife",
    district: "Canarias",
  });
  assert.ok(full(t).length <= 60, t.title);
  assert.ok(!/[-–—]\s*…?$/.test(t.title), t.title);
});

test("catalán en MAYÚSCULAS: «amb», «per» en minúscula", () => {
  const t = jobTitleTag({ title: "FACULTATIU/IVA ESPECIALISTA EN NEUROLOGIA AMB PERFIL ORIENTAT", company: "Oferta vía Col·legi de Metges de Barcelona", city: "Barcelona", district: "Cataluña" });
  assert.ok(!/\bAMB\b|\bIVA\b/.test(t.title), t.title);
  assert.ok(full(t).length <= 60, t.title);
});

test("sin ciudad repetida: nombre en inglés y comunidad con lugar en el puesto", () => {
  const a = jobTitleTag({ title: "Óptico en Sevilla", company: "Multiópticas", city: "Seville", district: "Andalucía" });
  assert.ok(!/Seville/.test(a.title), a.title);
  const b = jobTitleTag({ title: "Farmacéutico/a adjunto/a - A Coruña (La Coruña)", company: "Oferta vía Consejo General de Colegios Farmacéuticos", city: "Galicia", district: "Galicia" });
  assert.ok(!/en Galicia/.test(b.title), b.title);
  const c = jobTitleTag({ title: "Enfermero/a", company: "Sergas", city: "Galicia", district: "Galicia" });
  assert.match(c.title, /en Galicia/);
});

test("ciudad en formato INE: «Coruña, A» → «A Coruña»", () => {
  const t = jobTitleTag({ title: "Gerocultor/a", company: "Ballesol", city: "Coruña, A", district: "Galicia" });
  assert.equal(t.title, "Gerocultor/a en A Coruña — Ballesol");
});
