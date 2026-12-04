/** Correr: node --test src/lib/stale-expired.test.ts (Node 24). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSlugIndex, isStaleExpired } from "./stale-expired";

const now = Date.parse("2026-12-04T10:00:00Z");
test("C5: expirada há > 30 dias → 410; viva ou recente → não", () => {
  const idx = buildSlugIndex([
    { slug: "a", status: "expired", lastSeenAt: "2026-10-20T00:00:00Z" },
    { slug: "b", status: "expired", lastSeenAt: "2026-11-10T00:00:00Z" },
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
