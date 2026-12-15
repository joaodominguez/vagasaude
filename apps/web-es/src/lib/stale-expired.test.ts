/** Correr: node --test src/lib/stale-expired.test.ts (Node 24). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSlugIndex, isStaleExpired } from "./stale-expired";

const now = Date.parse("2026-12-04T10:00:00Z");
test("C5: expirada há > 7 dias → 410; viva ou recente → não", () => {
  const idx = buildSlugIndex([
    { slug: "a", status: "expired", lastSeenAt: "2026-11-20T00:00:00Z" },
    { slug: "b", status: "expired", lastSeenAt: "2026-12-01T00:00:00Z" },
    { slug: "c", status: "expired", lastSeenAt: "2026-11-01T00:00:00Z" },
    { slug: "c", status: "published", lastSeenAt: "2026-12-04T00:00:00Z" },
    { slug: "d", status: "expired", lastSeenAt: null },
  ]);
  assert.equal(isStaleExpired(idx.get("a"), now), true);
  assert.equal(isStaleExpired(idx.get("b"), now), false);
  assert.equal(isStaleExpired(idx.get("c"), now), false);
  assert.equal(isStaleExpired(idx.get("d"), now), false);
  assert.equal(isStaleExpired(idx.get("zzz"), now), false);
});

test("15/12: duplicada sem original viva → 410 aos 7 dias; com original viva → não (a página faz 308)", () => {
  const n = Date.parse("2026-12-15T10:00:00Z");
  const idx = buildSlugIndex([
    { slug: "dup-velha", status: "duplicate", dedupeHash: "x1", lastSeenAt: "2026-11-20T00:00:00Z" },
    { slug: "dup-recente", status: "duplicate", dedupeHash: "x2", lastSeenAt: "2026-12-14T00:00:00Z" },
    { slug: "dup-hash", status: "duplicate", dedupeHash: "h1", lastSeenAt: "2026-11-01T00:00:00Z" },
    { slug: "orig-hash", status: "published", dedupeHash: "h1", lastSeenAt: "2026-12-15T00:00:00Z" },
    { slug: "dup-nomeada", status: "duplicate", dedupeHash: "h2", reviewReason: "Duplicado de fonte:123", lastSeenAt: "2026-11-01T00:00:00Z" },
    { slug: "orig-nomeada", status: "published", source: "fonte", sourceId: "123", dedupeHash: "h3", lastSeenAt: "2026-12-15T00:00:00Z" },
    { slug: "revisao", status: "pending_review", lastSeenAt: "2026-11-01T00:00:00Z" },
    { slug: "escondida", status: "hidden", lastSeenAt: "2026-11-01T00:00:00Z" },
  ]);
  assert.equal(isStaleExpired(idx.get("dup-velha"), n), true);
  assert.equal(isStaleExpired(idx.get("dup-recente"), n), false);
  assert.equal(isStaleExpired(idx.get("dup-hash"), n), false);
  assert.equal(isStaleExpired(idx.get("dup-nomeada"), n), false);
  assert.equal(isStaleExpired(idx.get("revisao"), n), false);
  assert.equal(isStaleExpired(idx.get("escondida"), n), false);
});
