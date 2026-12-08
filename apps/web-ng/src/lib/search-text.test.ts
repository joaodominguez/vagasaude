/**
 * Tests of the tolerant search (accents, plurals, -ing/-ed, order, stopwords, synonyms). Run (in the app folder):
 *   ./node_modules/.bin/tsc src/lib/search-text.ts src/lib/search-text.test.ts \
 *     --outDir /tmp/st-test --module commonjs --target es2020 --skipLibCheck --esModuleInterop \
 *     && node --test /tmp/st-test/
 */
import test from "node:test";
import assert from "node:assert/strict";
import { lightText, parseQuery, stemmedHasAll, stemmedText } from "./search-text";

const LANG = "en";
function hit(text: string, query: string) {
  return stemmedHasAll(stemmedText(text, LANG), parseQuery(query, LANG));
}

test("finds", () => {
  assert.ok(hit("Staff Nurse", "nurses"), "nurses in Staff Nurse");
  assert.ok(hit("Nurses", "nurse"), "nurse in Nurses");
  assert.ok(hit("Nursing Officer", "nurse"), "nurse in Nursing Officer");
  assert.ok(hit("Registered Nurse", "NURSING"), "NURSING in Registered Nurse");
  assert.ok(hit("Medical Officer", "doctors"), "doctors in Medical Officer");
  assert.ok(hit("Consultant Physician", "doctor"), "doctor in Consultant Physician");
  assert.ok(hit("Pharmacist", "pharmacy"), "pharmacy in Pharmacist");
  assert.ok(hit("Pharmacy Technician", "pharmacies"), "pharmacies in Pharmacy Technician");
  assert.ok(hit("Medical Laboratory Scientist", "lab scientist"), "lab scientist in Medical Laboratory Scientist");
  assert.ok(hit("Laboratory Technician", "lab technicians"), "lab technicians in Laboratory Technician");
  assert.ok(hit("Community Health Extension Worker", "CHEW"), "CHEW in Community Health Extension Worker");
  assert.ok(hit("JCHEW", "chews"), "chews in JCHEW");
  assert.ok(hit("House Officer", "housemanship"), "housemanship in House Officer");
  assert.ok(hit("Midwives needed", "midwifery"), "midwifery in Midwives");
  assert.ok(hit("Health Services Manager", "manager health"), "word order does not matter");
  assert.ok(hit("Head of Nursing Services", "head nursing"), "stopwords ignored");
});

test("does not find", () => {
  assert.ok(!hit("Pharmacy Technician", "doctor"), "doctor not in Pharmacy Technician");
  assert.ok(!hit("Staff Nurse", "doctor"), "doctor not in Staff Nurse");
  assert.ok(!hit("Staff Nurse", "midwife"), "midwife not in Staff Nurse");
});

test("description: plural only (avoids 'nursing home' bringing every nurse job)", () => {
  const job = (desc: string) => stemmedText("Auxiliary", LANG) + lightText(desc, LANG);
  const q = parseQuery("nurse", LANG);
  assert.ok(!stemmedHasAll(job("Visits to the nursing home"), q));
  assert.ok(stemmedHasAll(job("We need a nurse"), q));
  assert.ok(stemmedHasAll(job("Two nurses wanted"), q));
});
