#!/usr/bin/env python3
"""Broken-source warning: last N runs with 0 jobs or an error.

Usage (at the end of run-scrapers.sh):
    python3 tools/scraper_health.py /var/www/medjobs/data/scraper-runs.json

Sends an email (Resend, legacy provider: off unless RESEND_API_KEY, EMAIL_FROM and ALERTS_TO
are all set) only when the list of broken sources changes; otherwise it just prints.
Sources expected to fail on the server can be ignored with HEALTH_IGNORE=a,b.
Sources where 0 jobs is normal (e.g. a small careers page) go in HEALTH_ALLOW_EMPTY=a,b:
they only count as broken when they return an error.
"""
from __future__ import annotations

import json
import os
import sys
from collections import defaultdict
from pathlib import Path

import httpx

RUNS_TO_CHECK = int(os.environ.get("HEALTH_RUNS", "4"))


def broken_sources(
    runs: list[dict], ignore: set[str], allow_empty: frozenset[str] = frozenset()
) -> dict[str, str]:
    by_source: dict[str, list[dict]] = defaultdict(list)
    for run in runs:
        by_source[run.get("source") or "?"].append(run)
    broken: dict[str, str] = {}
    for source, items in by_source.items():
        if source in ignore:
            continue
        recent = sorted(items, key=lambda r: r.get("startedAt") or "", reverse=True)
        recent = recent[:RUNS_TO_CHECK]
        if len(recent) < RUNS_TO_CHECK:
            continue
        if source in allow_empty:
            failed = all(r.get("status") == "error" for r in recent)
        else:
            failed = all(r.get("status") == "error" or not r.get("found") for r in recent)
        if failed:
            last = recent[0]
            reason = (last.get("error") or "0 jobs")[:160]
            broken[source] = f"{reason} (since {(recent[-1].get('startedAt') or '?')[:16]})"
    return broken


def send_email(subject: str, body: str) -> None:
    emailit = (os.environ.get("EMAIL_PROVIDER") or "").strip().lower() == "emailit"  # por omissão: Resend
    key = os.environ.get("EMAILIT_API_KEY" if emailit else "RESEND_API_KEY")
    sender = os.environ.get("EMAIL_FROM")
    to = os.environ.get("ALERTS_TO")
    if not (key and sender and to):
        return
    httpx.post(
        "https://api.emailit.com/v2/emails" if emailit else "https://api.resend.com/emails",
        headers={"Authorization": f"Bearer {key}"},
        json={
            "from": sender,
            "to": [a.strip() for a in to.split(",") if a.strip()],
            "subject": subject,
            "text": body,
        },
        timeout=30,
    ).raise_for_status()


def main() -> int:
    runs_path = Path(sys.argv[1])
    state_path = runs_path.with_name("scraper-health-state.json")
    data = json.loads(runs_path.read_text(encoding="utf-8"))
    runs = data if isinstance(data, list) else data.get("runs", [])
    ignore = {s for s in os.environ.get("HEALTH_IGNORE", "").split(",") if s}
    allow_empty = frozenset(s for s in os.environ.get("HEALTH_ALLOW_EMPTY", "").split(",") if s)
    broken = broken_sources(runs, ignore, allow_empty)

    for source, reason in sorted(broken.items()):
        print(f"[scraper-health] BROKEN {source}: {reason}")
    if not broken:
        print("[scraper-health] all sources OK")

    try:
        previous = set(json.loads(state_path.read_text(encoding="utf-8")))
    except (OSError, ValueError):
        previous = set()
    current = set(broken)
    if current != previous:
        site = os.environ.get("NEXT_PUBLIC_SITE_URL") or runs_path.parent.parent.name
        lines = [f"- {s}: {broken[s]}" for s in sorted(current)] or ["(none)"]
        body = "Broken sources:\n" + "\n".join(lines)
        recovered = sorted(previous - current)
        if recovered:
            body += "\n\nRecovered: " + ", ".join(recovered)
        try:
            send_email(f"[MedJobs] scrapers {site}: {len(current)} broken", body)
        except httpx.HTTPError as exc:
            print(f"[scraper-health] email failed: {exc}")
        state_path.write_text(json.dumps(sorted(current)), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
