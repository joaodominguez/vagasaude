from __future__ import annotations

import json
import os
import sys
import time
from datetime import datetime, timezone
from typing import Any

import httpx

from common.models import JobPayload


def _mirror_to_cms(payload: dict[str, Any], site_result: dict[str, Any]) -> None:
    """J3 (02/12/2026): envia o MESMO lote ao CMS depois de o site o ter aceite.

    Ligado só com CMS_INGEST_URL + CMS_INGEST_TENANT + CMS_INGEST_TOKEN. Nunca falha a corrida: qualquer erro
    do CMS fica registado (stderr e CMS_INGEST_LOG, uma linha JSON por lote) e o site continua a ser a fonte.
    """
    base = (os.environ.get("CMS_INGEST_URL") or "").rstrip("/")
    tenant = os.environ.get("CMS_INGEST_TENANT") or ""
    token = os.environ.get("CMS_INGEST_TOKEN") or ""
    if not (base and tenant and token):
        return
    started = time.monotonic()
    entry: dict[str, Any] = {
        "at": datetime.now(timezone.utc).isoformat(),
        "source": payload.get("source"),
        "jobs": len(payload.get("jobs") or []),
        "site": {k: site_result.get(k) for k in ("created", "updated", "ignored", "review", "total")},
    }
    try:
        with httpx.Client(timeout=120.0) as client:
            response = client.post(
                f"{base}/api/site-jobs/ingest",
                params={"tenant": tenant},
                json=payload,
                headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
            )
        entry["status"] = response.status_code
        try:
            body = response.json()
            entry["cms"] = (
                {k: body.get(k) for k in ("created", "updated", "ignored", "review", "total")}
                if isinstance(body, dict)
                else None
            )
        except ValueError:
            entry["cms"] = None
        if response.status_code != 200:
            print(f"[cms-ingest] {payload.get('source')}: CMS respondeu {response.status_code}", file=sys.stderr)
    except Exception as exc:  # noqa: BLE001 — o CMS nunca pode partir a corrida
        entry["status"] = "erro"
        entry["error"] = str(exc)[:200]
        print(f"[cms-ingest] {payload.get('source')}: erro a enviar ao CMS: {exc}", file=sys.stderr)
    entry["ms"] = round((time.monotonic() - started) * 1000)
    log_path = os.environ.get("CMS_INGEST_LOG")
    if log_path:
        try:
            with open(log_path, "a", encoding="utf-8") as fh:
                fh.write(json.dumps(entry, ensure_ascii=False) + "\n")
        except OSError as exc:
            print(f"[cms-ingest] sem escrita em {log_path}: {exc}", file=sys.stderr)


def ingest_jobs(
    source: str,
    jobs: list[JobPayload],
    *,
    base_url: str | None = None,
    token: str | None = None,
    expire_missing: bool = True,
    authoritative: bool = False,
) -> dict[str, Any]:
    # Sin valor por defecto: el 3010 es el puerto del sitio PT en el servidor.
    base_raw = base_url or os.environ.get("INGEST_BASE_URL")
    if not base_raw:
        raise RuntimeError("Define INGEST_BASE_URL (URL de la app web-es, sin valor por defecto).")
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
        result = response.json()
    # J3: só depois de o site aceitar o lote (se o site falhar, o CMS não recebe nada e os dois ficam alinhados).
    _mirror_to_cms(payload, result if isinstance(result, dict) else {})
    return result
