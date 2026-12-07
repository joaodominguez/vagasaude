"""Indexing API PT: reserva de quota para as vagas novas dos lotes seguintes (J3)."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))

import indexing_notify as ix  # noqa: E402


def test_reserva_para_os_lotes_seguintes():
    from datetime import datetime, timezone

    # Lotes de 6 em 6 h; a quota reinicia à meia-noite do Pacífico (08:00 UTC no inverno).
    assert ix.runs_left_in_quota_day(6, datetime(2026, 12, 7, 12, 15, tzinfo=timezone.utc)) == 3
    assert ix.runs_left_in_quota_day(6, datetime(2026, 12, 8, 6, 45, tzinfo=timezone.utc)) == 0
    assert ix.deletions_allowed(200, 119, 3, 40) == 0
    assert ix.deletions_allowed(200, 30, 3, 40) == 50
    assert ix.deletions_allowed(70, 30, 0, 40) == 40
