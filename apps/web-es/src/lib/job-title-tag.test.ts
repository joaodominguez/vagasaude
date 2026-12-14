/** Correr: npx tsx --test src/lib/job-title-tag.test.ts */
import assert from "node:assert/strict";
import test from "node:test";
import { jobTitleTag, shortCompany } from "./job-title-tag";

const BRAND = " | Empleo Salud";
const full = (t: { title: string; absolute: boolean }) => (t.absolute ? t.title : t.title + BRAND);

test("MAYÚSCULAS y paréntesis con la empresa: «Enfermero/a en Puebla», ≤ 60", () => {
  const t = jobTitleTag({
    title: "ENFERMERO/A GENERAL TURNO NOCTURNO FIN DE SEMANA (HOSPITAL ANGELES PUEBLA)",
    company: "Hospital Ángeles",
    city: "Puebla",
    district: "Puebla",
  });
  assert.ok(full(t).length <= 60, t.title);
  assert.ok(!/ENFERMERO|ANGELES/.test(t.title), t.title);
  assert.match(t.title, /Puebla/);
});

test("intermediario no es empresa: «Vacante vía …» fuera", () => {
  assert.equal(shortCompany("Vacante vía Colegio Mexicano de Químicos"), "");
  const t = jobTitleTag({ title: "Químico/a laboratorista - Guadalajara", company: "Vacante vía Colegio Mexicano de Químicos", city: "Guadalajara", district: "Jalisco" });
  assert.equal(full(t), "Químico/a laboratorista en Guadalajara | Empleo Salud");
});

test("sigla de la empresa y marca solo si cabe", () => {
  assert.equal(shortCompany("Instituto Mexicano del Seguro Social (IMSS)"), "IMSS");
  const t = jobTitleTag({ title: "Trabajador/a Social", company: "Médica Sur", city: "Puebla", district: "Puebla" });
  assert.equal(full(t), "Trabajador/a Social en Puebla — Médica Sur | Empleo Salud");
});

test("referencias internas fuera del título", () => {
  const t = jobTitleTag({
    title: "Auxiliar de enfermería ref.:(7938) — Mérida",
    company: "Clínica de Mérida",
    city: "Mérida",
    district: "Yucatán",
  });
  assert.ok(!/ref/i.test(t.title), t.title);
  assert.ok(full(t).length <= 60, t.title);
});

test("muy largo → corte limpio, sin conector ni guion al final", () => {
  const t = jobTitleTag({
    title: "Técnico en Urgencias Médicas (TUM) para Zona Metropolitana - Ambulancias Terrestres (San Pedro Garza García)",
    company: "Ambulancias Ejemplo",
    city: "San Pedro Garza García",
    district: "Nuevo León",
  });
  assert.ok(full(t).length <= 60, t.title);
  assert.ok(!/[-–—]\s*…?$/.test(t.title), t.title);
});

test("sin ciudad repetida: nombre en inglés y estado con lugar en el puesto", () => {
  const a = jobTitleTag({ title: "Fisioterapeuta en Ciudad de México", company: "Clínica Ejemplo", city: "Mexico City", district: "Ciudad de México" });
  assert.ok(!/Mexico City/.test(a.title), a.title);
  const b = jobTitleTag({ title: "Farmacéutico/a adjunto/a - Monterrey", company: "Farmacia Ejemplo", city: "Nuevo León", district: "Nuevo León" });
  assert.ok(!/en Nuevo León/.test(b.title), b.title);
  const c = jobTitleTag({ title: "Enfermero/a", company: "IMSS", city: "Jalisco", district: "Jalisco" });
  assert.match(c.title, /en Jalisco/);
});
