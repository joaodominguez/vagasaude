import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { getMwIndex } from "./jobs-mw-index";

test("duplicadas contam como encerradas no índice do proxy; em revisão conta como viva", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "mw-index-"));
  try {
    const jobs = [
      { slug: "dup-velha", status: "duplicate", lastSeenAt: "2026-11-01T00:00:00Z" },
      { slug: "dup-viva", status: "duplicate", lastSeenAt: "2026-11-01T00:00:00Z" },
      { slug: "dup-viva", status: "published", lastSeenAt: "2026-12-15T00:00:00Z" },
      { slug: "revisao", status: "pending_review", lastSeenAt: "2026-11-01T00:00:00Z" },
      { slug: "escondida", status: "hidden", lastSeenAt: "2026-11-01T00:00:00Z" },
      { slug: "dup-hash", status: "duplicate", dedupeHash: "h1", lastSeenAt: "2026-11-01T00:00:00Z" },
      { slug: "original-hash", status: "published", dedupeHash: "h1", lastSeenAt: "2026-12-15T00:00:00Z" },
      { slug: "dup-nomeada", status: "duplicate", dedupeHash: "h2", reviewReason: "Duplicado de panvel:123", lastSeenAt: "2026-11-01T00:00:00Z" },
      { slug: "original-nomeada", status: "published", source: "panvel", sourceId: "123", dedupeHash: "h3", lastSeenAt: "2026-12-15T00:00:00Z" },
    ];
    writeFileSync(path.join(dir, "jobs.json"), JSON.stringify({ jobs }));
    process.env.DATA_DIR = dir;
    const idx = getMwIndex();
    assert.ok(idx);
    assert.deepEqual(idx.slugs.get("dup-velha"), { live: 0, expired: 1, lastSeen: "2026-11-01T00:00:00Z" });
    assert.equal(idx.slugs.get("dup-viva")?.live, 1);
    assert.deepEqual(idx.slugs.get("revisao"), { live: 1, expired: 0, lastSeen: null });
    // Original viva (mesmo dedupeHash ou nomeada no reviewReason): não conta como encerrada → a página faz 308.
    assert.deepEqual(idx.slugs.get("dup-hash"), { live: 0, expired: 0, lastSeen: null });
    assert.deepEqual(idx.slugs.get("dup-nomeada"), { live: 0, expired: 0, lastSeen: null });
    assert.deepEqual(idx.slugs.get("escondida"), { live: 0, expired: 0, lastSeen: null });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
