from __future__ import annotations

import time
import unittest

from sources.gupy import GupyDetailCache, deadline_due, should_recheck_deadline

NOW = 1_796_000_000.0  # referência fixa


class DeadlineRecheckTests(unittest.TestCase):
    def test_deadline_due(self) -> None:
        self.assertTrue(deadline_due("2026-01-01", NOW))  # passado
        self.assertTrue(deadline_due(time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(NOW + 3600)), NOW))  # daqui a 1 h
        self.assertFalse(deadline_due(time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(NOW + 5 * 86400)), NOW))
        self.assertFalse(deadline_due(None, NOW))
        self.assertFalse(deadline_due("", NOW))
        self.assertFalse(deadline_due("lixo", NOW))

    def _cache(self, age_s: float) -> GupyDetailCache:
        c = GupyDetailCache(None)
        c.entries[c.key("rededor", 1)] = {"t": int(NOW - age_s), "d": {"expiresAt": "2026-01-01"}}
        return c

    def test_recheck_only_when_due_and_entry_old_enough(self) -> None:
        old = self._cache(2 * 86400)
        self.assertTrue(should_recheck_deadline(old, "rededor", 1, {"expiresAt": "2026-01-01"}, NOW))
        fresh = self._cache(3600)  # lido há 1 h: não reler (máx. 1×/dia)
        self.assertFalse(should_recheck_deadline(fresh, "rededor", 1, {"expiresAt": "2026-01-01"}, NOW))
        future = self._cache(2 * 86400)
        far = time.strftime("%Y-%m-%d", time.gmtime(NOW + 30 * 86400))
        self.assertFalse(should_recheck_deadline(future, "rededor", 1, {"expiresAt": far}, NOW))
        self.assertFalse(should_recheck_deadline(old, "rededor", 1, {"expiresAt": None}, NOW))


if __name__ == "__main__":
    unittest.main()
