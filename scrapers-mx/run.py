#!/usr/bin/env python3
"""Empleo Salud México scraper runner.

Runs one or all sources and sends the result to POST {INGEST_BASE_URL}/api/ingest
(jobs) or /api/recruitment/ingest (sources with kind == "notices").

Guards:
  * a source that returns 0 items is NEVER sent to the ingest API (an empty or broken
    fetch must not expire existing jobs): the run is only reported;
  * `last_listings_complete` / `authoritative` on the scraper keep their IT meaning;
  * `--dry-run` and `--dump` never call the ingest API.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common.api_client import ingest_jobs, ingest_notices
from common.models import JobPayload
from common.scraper_runs import report_scraper_run
from sources import DISABLED_SCRAPERS, SCRAPERS


def source_kind(scraper) -> str:
    return getattr(scraper, "kind", "jobs")


def fetch_items(scraper) -> list:
    """Jobs (JobPayload) or notices (dict), depending on the source kind."""
    if source_kind(scraper) == "notices":
        return scraper.fetch_notices()
    return scraper.fetch()


def item_to_dict(item) -> dict:
    return item if isinstance(item, dict) else item.to_dict()


def dump_items(dump_dir: Path, slug: str, kind: str, items: list, complete: bool = True) -> Path:
    dump_dir.mkdir(parents=True, exist_ok=True)
    path = dump_dir / f"{slug}.json"
    key = "notices" if kind == "notices" else "jobs"
    body = {"source": slug, "kind": kind, "complete": complete, key: [item_to_dict(i) for i in items]}
    path.write_text(json.dumps(body, ensure_ascii=False, indent=2), encoding="utf-8")
    return path


def run_source(slug: str, dry_run: bool = False, dump_dir: Path | None = None, from_dump: Path | None = None) -> dict:
    scraper_cls = SCRAPERS.get(slug) or DISABLED_SCRAPERS[slug]
    scraper = scraper_cls()
    kind = source_kind(scraper)
    noun = "notices" if kind == "notices" else "jobs"
    started = time.time()
    started_at = datetime.now(timezone.utc).isoformat()
    local_only = dry_run or dump_dir is not None
    try:
        if from_dump is not None:
            # Carga de un volcado ya recogido (una sola visita por URL: no se vuelve a recoger).
            body = json.loads((from_dump / f"{slug}.json").read_text(encoding="utf-8"))
            items = [JobPayload(**j) for j in body.get("jobs", [])]
            scraper.last_listings_complete = bool(body.get("complete", True))
        else:
            items = fetch_items(scraper)
        elapsed = round(time.time() - started, 2)
        print(f"[{slug}] {len(items)} {noun} in {elapsed}s")

        if dump_dir is not None:
            path = dump_items(dump_dir, slug, kind, items, bool(getattr(scraper, "last_listings_complete", True)))
            print(f"[{slug}] payload written to {path}")

        if local_only:
            if dry_run and dump_dir is None:
                print(json.dumps([item_to_dict(i) for i in items[:3]], ensure_ascii=False, indent=2))
            result = {"source": slug, "kind": kind, "found": len(items), "dry_run": True,
                      "elapsed": elapsed, "status": "ok"}
        elif not items:
            # GUARD: never send an empty batch with expireMissing: it would wipe existing jobs.
            print(f"[{slug}] 0 {noun}: ingest skipped (empty-run guard); existing data left untouched")
            result = {"source": slug, "kind": kind, "found": 0, "skipped_ingest": True,
                      "elapsed": elapsed, "status": "ok"}
        else:
            expire_missing = True
            if hasattr(scraper, "last_listings_complete"):
                expire_missing = bool(getattr(scraper, "last_listings_complete"))
                if not expire_missing:
                    print(f"[{slug}] soft-expire off (incomplete batch: {len(items)} {noun})")
            if kind == "notices":
                ingest = ingest_notices(slug, items, expire_missing=False)
            else:
                ingest = ingest_jobs(
                    slug,
                    items,
                    expire_missing=expire_missing,
                    authoritative=bool(getattr(scraper, "authoritative", False)),
                )
            print(f"[{slug}] ingest: {ingest}")
            result = {"source": slug, "kind": kind, "found": len(items), "ingest": ingest,
                      "elapsed": elapsed, "status": "ok"}

        if not local_only:
            ing = result.get("ingest") or {}
            report_scraper_run(
                {
                    "source": slug,
                    "status": "ok",
                    "found": len(items),
                    "created": ing.get("created"),
                    "updated": ing.get("updated"),
                    "ignored": ing.get("ignored"),
                    "review": ing.get("review"),
                    "elapsed": elapsed,
                    "startedAt": started_at,
                    "error": None,
                }
            )
        return result
    except Exception as exc:  # noqa: BLE001
        elapsed = round(time.time() - started, 2)
        print(f"[{slug}] ERROR: {exc}", file=sys.stderr)
        if not local_only:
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
    parser = argparse.ArgumentParser(description="Empleo Salud México scrapers")
    parser.add_argument(
        "--source",
        choices=sorted(SCRAPERS.keys()) + sorted(DISABLED_SCRAPERS.keys()) + ["all"],
        default="all",
        help="Source to run ('all' skips DISABLED_SCRAPERS: irc, fhi360, fuzu)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Only list the items; nothing is sent to the API",
    )
    parser.add_argument(
        "--dump",
        metavar="DIR",
        help="Write each source's payload to DIR/<slug>.json (for local ingest); nothing is sent to the API",
    )
    parser.add_argument(
        "--from-dump",
        metavar="DIR",
        help="Ingest DIR/<slug>.json (written by --dump) instead of scraping again",
    )
    parser.add_argument(
        "--once",
        action="store_true",
        help="Run once (default behaviour)",
    )
    args = parser.parse_args()

    if not SCRAPERS:
        print("No scrapers registered (scrapers-mx/sources/__init__.py).")
        return 0
    sources = sorted(SCRAPERS.keys()) if args.source == "all" else [args.source]
    dump_dir = Path(args.dump) if args.dump else None
    summaries = [run_source(slug, dry_run=args.dry_run, dump_dir=dump_dir, from_dump=Path(args.from_dump) if args.from_dump else None) for slug in sources]

    print(json.dumps({"ok": True, "results": summaries}, ensure_ascii=False, indent=2))
    return 0 if all(item.get("status") != "error" and "error" not in item for item in summaries) else 1


if __name__ == "__main__":
    raise SystemExit(main())
