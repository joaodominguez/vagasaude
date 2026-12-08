import assert from "node:assert/strict";
import { test } from "node:test";
import { mapEmploymentType } from "./employment-type";

test("contract from the source", () => {
  assert.equal(mapEmploymentType({ contract: "Permanent" }), "FULL_TIME");
  assert.equal(mapEmploymentType({ contract: "Consultancy" }), "CONTRACTOR");
  assert.equal(mapEmploymentType({ contract: "Internship", description: "contract position, full-time" }), "INTERN");
  assert.equal(mapEmploymentType({ contract: "Part-time" }), "PART_TIME");
  assert.equal(mapEmploymentType({ contract: "Locum / shifts" }), "PER_DIEM");
});

test("no indication: undefined; \"Shifts\" is not a type", () => {
  assert.equal(mapEmploymentType({ contract: "Shifts", title: "Staff Nurse" }), undefined);
  assert.equal(mapEmploymentType({ contract: null, title: "Medical Officer", description: "" }), undefined);
});

test("fixed-term is not full-time because of \"permanent\" in the contract field", () => {
  assert.equal(mapEmploymentType({ contract: "Permanent", title: "Fixed-term appointment for 10 posts" }), "TEMPORARY");
  assert.deepEqual(mapEmploymentType({ contract: "Fixed-term", description: "full-time posts on a fixed-term basis" }), ["TEMPORARY", "FULL_TIME"]);
});

test("weekly hours decide when no contract type is given", () => {
  assert.equal(mapEmploymentType({ description: "Working hours: 20 hours a week" }), "PART_TIME");
  assert.equal(mapEmploymentType({ description: "40 hours per week" }), "FULL_TIME");
});
