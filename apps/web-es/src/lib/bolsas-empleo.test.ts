import assert from "node:assert/strict";
import test from "node:test";
import { BOLSA_SERVICES, BOLSAS_CHECKED_AT, formatDateES } from "./bolsas-empleo";
import { districts } from "./taxonomies";

test("18 servicios de salud, enlaces https y comunidades del catálogo", () => {
  assert.equal(BOLSA_SERVICES.length, 18);
  const known = new Set<string>(districts);
  for (const service of BOLSA_SERVICES) {
    assert.match(service.url, /^https:\/\//, service.label);
    for (const region of service.regions) assert.ok(known.has(region), `${service.label}: ${region}`);
  }
  const covered = new Set(BOLSA_SERVICES.flatMap((s) => s.regions));
  for (const region of known) if (region !== "España") assert.ok(covered.has(region), `falta ${region}`);
});

test("fecha de verificación", () => {
  assert.equal(formatDateES(BOLSAS_CHECKED_AT), "04/12/2026");
});
