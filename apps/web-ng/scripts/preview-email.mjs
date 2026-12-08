// Local preview of the alert email (daily digest): sends nothing.
// Usage: DATA_DIR=<folder with jobs.json> node scripts/preview-email.mjs <output-folder> [profession] [state]
// Writes digest.html (images point to public/email/ on disk) and digest.txt.
import { createJiti } from "jiti";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [out, profession = "", district = ""] = process.argv.slice(2);
if (!out) {
  console.error("Usage: node scripts/preview-email.mjs <output-folder> [profession] [state]");
  process.exit(1);
}
process.env.DATA_DIR ??= path.join(root, "data");

const jiti = createJiti(import.meta.url, { alias: { "@": path.join(root, "src") }, moduleCache: false });
const { listJobCards } = await jiti.import("../src/lib/job-store.ts");
const { alertMatchesJob } = await jiti.import("../src/lib/alerts.ts");
const { newJobsDigestEmail } = await jiti.import("../src/lib/email.ts");
const { SITE_URL } = await jiti.import("../src/lib/seo.ts");

const all = await listJobCards();
const alert = {
  id: "preview", email: "preview@example.com", token: "preview-token", status: "active",
  filters: { ...(profession ? { profession } : {}), ...(district ? { district } : {}) },
  createdAt: "", updatedAt: "", confirmedAt: null, unsubscribedAt: null,
};
const matching = all
  .filter((job) => alertMatchesJob(alert, job))
  .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

// 5 varied real jobs: the most recent, but with one with a salary, one public and one private if they exist.
const picked = [];
const add = (job) => job && !picked.includes(job) && picked.length < 5 && picked.push(job);
add(matching.find((j) => j.salary && /\d/.test(j.salary)));
add(matching.find((j) => j.sector === "Public"));
add(matching.find((j) => j.sector === "Private"));
for (const job of matching) add(job);
picked.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

const email = newJobsDigestEmail(alert, picked, matching.length, all);
const emailDir = pathToFileURL(path.join(root, "public", "email") + "/").href;
mkdirSync(out, { recursive: true });
writeFileSync(path.join(out, "digest.html"), email.html.replaceAll(`${SITE_URL}/email/`, emailDir), "utf8");
writeFileSync(path.join(out, "digest.txt"), `${email.subject}\n\n${email.text}\n`, "utf8");
console.log(`[preview] ${picked.length}/${matching.length} jobs - ${email.subject}`);
