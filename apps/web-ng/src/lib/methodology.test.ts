/** Run: node --test src/lib/methodology.test.ts (Node 24, with a TypeScript loader) or compile with tsc. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { sourceGroups } from "./methodology";

const S = [
  { id: "nohil", name: "Nigeria Health Jobs Portal", shortName: "NHJ", url: "https://example.gov.ng/", sector: "Public" },
  { id: "lekki", name: "Lekki Specialist Hospital", shortName: "Lekki", url: "https://example.com/", sector: "Private" },
  { id: "reliefweb", name: "ReliefWeb", shortName: "ReliefWeb", url: "https://reliefweb.int/", sector: "NGO & International" },
  { id: "staffco", name: "Staffco Recruitment Agency", shortName: "Staffco", url: "https://example.org/", sector: "Private" },
  { id: "empty", name: "No jobs", shortName: "Empty", url: "https://x/", sector: "Public" },
];
test("groups by type with real counts, without empty sources", () => {
  const jobs = [{ source: "nohil" }, { source: "nohil" }, { source: "lekki" }, { source: "reliefweb" }, { source: "staffco" }, { source: "unknown" }];
  const g = sourceGroups(jobs, S);
  assert.deepEqual(g.map((x) => [x.kind, x.total, x.items.map((i) => i.id)]), [
    ["public", 2, ["nohil"]],
    ["private", 1, ["lekki"]],
    ["ngo", 1, ["reliefweb"]],
    ["agency", 1, ["staffco"]],
  ]);
});
