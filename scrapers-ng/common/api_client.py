from __future__ import annotations

import os
from typing import Any

import httpx

from common.models import JobPayload


def ingest_jobs(
    source: str,
    jobs: list[JobPayload],
    *,
    base_url: str | None = None,
    token: str | None = None,
    expire_missing: bool = True,
    authoritative: bool = False,
) -> dict[str, Any]:
    # No default value on purpose: every market has its own port on the server.
    base_raw = base_url or os.environ.get("INGEST_BASE_URL")
    if not base_raw:
        raise RuntimeError("Set INGEST_BASE_URL (URL of the web-ng app, no default value).")
    base = base_raw.rstrip("/")
    auth = token or os.environ.get("SCRAPER_API_TOKEN") or ""
    payload = {
        "source": source,
        "jobs": [job.to_dict() for job in jobs],
        "expireMissing": expire_missing,
    }
    if authoritative:
        payload["authoritative"] = True
    headers = {"Content-Type": "application/json"}
    if auth:
        headers["Authorization"] = f"Bearer {auth}"

    with httpx.Client(timeout=60.0) as client:
        response = client.post(f"{base}/api/ingest", json=payload, headers=headers)
        response.raise_for_status()
        return response.json()


def ingest_notices(
    source: str,
    notices: list[dict[str, Any]],
    *,
    base_url: str | None = None,
    token: str | None = None,
    expire_missing: bool = False,
) -> dict[str, Any]:
    """POST recruitment notices (aggregated adverts, not jobs) to /api/recruitment/ingest."""
    base_raw = base_url or os.environ.get("INGEST_BASE_URL")
    if not base_raw:
        raise RuntimeError("Set INGEST_BASE_URL (URL of the web-ng app, no default value).")
    base = base_raw.rstrip("/")
    auth = token or os.environ.get("SCRAPER_API_TOKEN") or ""
    payload: dict[str, Any] = {"source": source, "notices": notices}
    if expire_missing:
        payload["expireMissing"] = True
    headers = {"Content-Type": "application/json"}
    if auth:
        headers["Authorization"] = f"Bearer {auth}"
    with httpx.Client(timeout=60.0) as client:
        response = client.post(f"{base}/api/recruitment/ingest", json=payload, headers=headers)
        response.raise_for_status()
        return response.json()
