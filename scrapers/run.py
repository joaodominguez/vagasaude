#!/usr/bin/env python3
from __future__ import annotations

import argparse
import contextlib
import fcntl
import json
import re
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common.api_client import ingest_jobs
from common.scraper_runs import report_scraper_run
from sources import SCRAPERS


# net_empregos passou a RSS multi-query (sem Chrome); HTML é opcional via httpx.
CHROME_SERIALIZED_SOURCES = {"ipo_porto", "pharmabsc", "aefful"}
CHROME_LOCK_PATH = "/tmp/vagasaude-chrome-scraper.lock"


TITLE_ONLY_REASON = "Só o título, sem o anúncio completo"


def _plain(text: str | None) -> str:
    return re.sub(r"[^0-9a-zà-ÿ]+", " ", (text or "").lower()).strip()


def hold_title_only(jobs) -> int:
    """10/12/2026: nunca publicar uma vaga só com o título (ou quase nada).

    O CMS usa o título como descrição quando ela vem vazia, por isso a vaga
    seguia publicada. Ficam em revisão (reversível) até haver anúncio completo.
    Motivo próprio, para que uma vaga já publicada também saia.
    """
    held = 0
    for job in jobs:
        if job.status != "published":
            continue
        desc = _plain(job.description)
        if len(desc) < 40 or desc == _plain(job.title):
            job.status = "pending_review"
            job.review_reason = TITLE_ONLY_REASON
            held += 1
    return held


@contextlib.contextmanager
def chrome_serialized_source(slug: str):
    """
    Some sources require a full Chrome/Playwright session.
    If the host is running multiple scraper invocations concurrently
    (e.g. via cron overlap), those sessions can conflict.
    """

    if slug not in CHROME_SERIALIZED_SOURCES:
        yield
        return

    # File-lock so separate runs don't overlap these heavy Chrome scrapers.
    with open(CHROME_LOCK_PATH, "w") as lock_fh:
        print(f"[{slug}] aguardando lock Chrome em {CHROME_LOCK_PATH}")
        fcntl.flock(lock_fh, fcntl.LOCK_EX)
        try:
            yield
        finally:
            # LOCK is released automatically on fd close, but keep it explicit.
            fcntl.flock(lock_fh, fcntl.LOCK_UN)


def run_source(slug: str, dry_run: bool = False) -> dict:
    scraper_cls = SCRAPERS[slug]
    scraper = scraper_cls()
    started = time.time()
    started_at = datetime.now(timezone.utc).isoformat()
    try:
        with chrome_serialized_source(slug):
            jobs = scraper.fetch()
        elapsed = round(time.time() - started, 2)
        print(f"[{slug}] {len(jobs)} vagas em {elapsed}s")

        if dry_run:
            preview = [job.to_dict() for job in jobs[:3]]
            print(json.dumps(preview, ensure_ascii=False, indent=2))
            result = {
                "source": slug,
                "found": len(jobs),
                "dry_run": True,
                "elapsed": elapsed,
                "status": "ok",
            }
        else:
            expire_missing = True
            if hasattr(scraper, "last_listings_complete"):
                expire_missing = bool(getattr(scraper, "last_listings_complete"))
                if not expire_missing:
                    print(
                        f"[{slug}] soft-expire desligado "
                        f"(lote incompleto: {len(jobs)} vagas)"
                    )
            held = hold_title_only(jobs)
            if held:
                print(f"[{slug}] {held} vagas só com o título ficam para revisão")
            ingest = ingest_jobs(slug, jobs, expire_missing=expire_missing)
            print(f"[{slug}] ingestão: {ingest}")
            result = {
                "source": slug,
                "found": len(jobs),
                "ingest": ingest,
                "elapsed": elapsed,
                "status": "ok",
            }

        if not dry_run:
            report_scraper_run(
                {
                    "source": slug,
                    "status": "ok",
                    "found": len(jobs),
                    "created": (result.get("ingest") or {}).get("created"),
                    "updated": (result.get("ingest") or {}).get("updated"),
                    "ignored": (result.get("ingest") or {}).get("ignored"),
                    "review": (result.get("ingest") or {}).get("review"),
                    "elapsed": elapsed,
                    "startedAt": started_at,
                    "error": None,
                }
            )
        return result
    except Exception as exc:  # noqa: BLE001
        elapsed = round(time.time() - started, 2)
        print(f"[{slug}] ERRO: {exc}", file=sys.stderr)
        if not dry_run:
            report_scraper_run(
                {
                    "source": slug,
                    "status": "error",
                    "found": 0,
                    "elapsed": elapsed,
                    "startedAt": started_at,
                    "error": str(exc),
                }
            )
        return {"source": slug, "error": str(exc), "status": "error", "elapsed": elapsed}


def main() -> int:
    parser = argparse.ArgumentParser(description="Scrapers VagaSaúde")
    parser.add_argument(
        "--source",
        choices=sorted(SCRAPERS.keys()) + ["all"],
        default="all",
        help="Fonte a executar",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Apenas lista vagas, sem enviar para a API",
    )
    parser.add_argument(
        "--once",
        action="store_true",
        help="Executa uma vez (comportamento por defeito)",
    )
    args = parser.parse_args()

    # SKIP_SOURCES=a,b: fontes que o VPS não corre no --source all (correm fora do VPS,
    # ex. run-pt-bloqueadas-mac.sh). Um --source <slug> explícito corre sempre.
    skip = {part.strip() for part in os.environ.get("SKIP_SOURCES", "").split(",") if part.strip()}
    sources = sorted(SCRAPERS.keys()) if args.source == "all" else [args.source]
    summaries = []
    for slug in sources:
        if args.source == "all" and slug in skip:
            print(f"[{slug}] SKIP — listado em SKIP_SOURCES (corre fora do VPS).")
            summaries.append({"source": slug, "status": "skipped"})
            continue
        summaries.append(run_source(slug, dry_run=args.dry_run))

    print(json.dumps({"ok": True, "results": summaries}, ensure_ascii=False, indent=2))
    return 0 if all(item.get("status") != "error" and "error" not in item for item in summaries) else 1


if __name__ == "__main__":
    raise SystemExit(main())
