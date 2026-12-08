from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Any

import httpx


def report_scraper_run(payload: dict[str, Any]) -> dict[str, Any] | None:
    """Send the result of a run to the app (history in the admin)."""
    base_raw = os.environ.get("INGEST_BASE_URL")
    if not base_raw:
        return None  # no URL, nowhere to report (no default value)
    base = base_raw.rstrip("/")
    auth = os.environ.get("SCRAPER_API_TOKEN") or ""
    if not auth:
        return None

    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {auth}",
    }
    body = {
        **payload,
        "finishedAt": payload.get("finishedAt")
        or datetime.now(timezone.utc).isoformat(),
    }
    try:
        with httpx.Client(timeout=30.0) as client:
            response = client.post(
                f"{base}/api/scraper-runs",
                json=body,
                headers=headers,
            )
            response.raise_for_status()
            return response.json()
    except Exception as exc:  # noqa: BLE001
        print(f"[scraper-runs] warning: {exc}")
        return None
