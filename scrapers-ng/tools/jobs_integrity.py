#!/usr/bin/env python3
"""Watches the integrity of jobs.json (same guard as the other markets).

Once, the jobs.json of a sister site was rebuilt from scratch: thousands of indexed jobs
returned 404 and Google for Jobs traffic dropped. The code never deletes jobs from the
file (it only changes the status to expired/duplicate), so the set of slugs can only grow.
This script runs at the end of every run-scrapers.sh and checks:

  1. jobs.json is readable and has jobs;
  2. no slug that existed in the previous run has disappeared (404 URLs);
  3. the total number of entries did not shrink and published ones did not drop by more than 30%;
  4. the file was updated in the last hours (scrapers have not stopped);
  5. sample pages (new and expired jobs) answer 200 on the local app.

Usage:
    python3 tools/jobs_integrity.py <data_dir> <local_base_url> <url_prefix>
    e.g. python3 tools/jobs_integrity.py /var/www/medjobs/data http://127.0.0.1:3018 /jobs/

Always prints the result. Sends an email (Resend, legacy provider: RESEND_API_KEY, EMAIL_FROM,
ALERTS_TO, off unless all are set) when the list of problems changes and, while it persists,
at most one reminder per day.
"""
from __future__ import annotations

import json
import os
import random
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import httpx

# Tolerated missing slugs (e.g. a one-off repair of a malformed slug).
MAX_MISSING_SLUGS = int(os.environ.get("INTEGRITY_MAX_MISSING", "10"))
MAX_PUBLISHED_DROP = float(os.environ.get("INTEGRITY_MAX_PUBLISHED_DROP", "0.30"))
MAX_AGE_HOURS = float(os.environ.get("INTEGRITY_MAX_AGE_HOURS", "13"))
REMIND_EVERY_SECONDS = 24 * 3600


def load_jobs(path: Path) -> list[dict]:
    data = json.loads(path.read_text(encoding="utf-8"))
    jobs = data.get("jobs") if isinstance(data, dict) else data
    if not isinstance(jobs, list):
        raise ValueError("unexpected format (no list of jobs)")
    return jobs



def http_status(url: str) -> int:
    try:
        return httpx.get(url, timeout=30, follow_redirects=False).status_code
    except httpx.HTTPError:
        return 0


def check(data_dir: Path, base_url: str, prefix: str, previous: dict) -> tuple[list[str], dict]:
    problems: list[str] = []
    jobs_path = data_dir / "jobs.json"
    try:
        jobs = load_jobs(jobs_path)
    except (OSError, ValueError) as exc:
        return [f"jobs.json unreadable: {exc}"], previous
    if not jobs:
        return ["jobs.json has no jobs"], previous

    slugs = {j.get("slug") for j in jobs if j.get("slug")}
    published = [j for j in jobs if j.get("status") == "published"]
    expired = [j for j in jobs if j.get("status") == "expired" and j.get("slug")]

    prev_slugs = set(previous.get("slugs") or [])
    missing = sorted(prev_slugs - slugs)
    lost_urls = len(missing) > MAX_MISSING_SLUGS
    if lost_urls:
        # Confirm on the app that the URLs really return 404 (not just missing from the file).
        codes = [f"{s} → {http_status(base_url + prefix + s)}" for s in missing[:3]]
        problems.append(
            f"{len(missing)} jobs disappeared from jobs.json since the last run "
            f"(indexed URLs may return 404). e.g.: {'; '.join(codes)}"
        )

    prev_total = int(previous.get("total") or 0)
    if prev_total and len(jobs) < prev_total:
        problems.append(f"total jobs in the file dropped: {prev_total} → {len(jobs)}")

    prev_pub = int(previous.get("published") or 0)
    if prev_pub >= 50 and len(published) < prev_pub * (1 - MAX_PUBLISHED_DROP):
        problems.append(f"published jobs dropped: {prev_pub} → {len(published)}")

    age_h = (time.time() - jobs_path.stat().st_mtime) / 3600
    if age_h > MAX_AGE_HOURS:
        problems.append(f"jobs.json not updated for {age_h:.0f} h (scrapers stopped?)")

    newest = sorted(published, key=lambda j: j.get("createdAt") or "", reverse=True)[:3]
    sample_jobs = newest + random.sample(expired, min(2, len(expired)))
    bad = []
    for job in sample_jobs:
        code = http_status(base_url + prefix + job["slug"])
        # Expired jobs may answer 410 on purpose (closed for > 7 days).
        if code != 200 and not (job.get("status") == "expired" and code == 410):
            bad.append(f"{prefix}{job['slug']} → {code}")
    if bad:
        problems.append("job pages without 200: " + "; ".join(bad))

    # After a URL loss keep the old reference: the alert persists until the jobs are back.
    keep_old = lost_urls or (prev_total and len(jobs) < prev_total)
    state = {
        "slugs": sorted(prev_slugs) if keep_old else sorted(slugs),
        "total": max(len(jobs), prev_total) if keep_old else len(jobs),
        "published": len(published),
        "checkedAt": datetime.now(timezone.utc).isoformat(),
    }
    return problems, state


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
    )


def main() -> int:
    if len(sys.argv) != 4:
        print(__doc__)
        return 2
    data_dir, base_url, prefix = Path(sys.argv[1]), sys.argv[2].rstrip("/"), sys.argv[3]
    state_path = data_dir / "jobs-integrity-state.json"
    try:
        previous = json.loads(state_path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        previous = {}

    problems, state = check(data_dir, base_url, prefix, previous.get("snapshot") or {})
    site = os.environ.get("NEXT_PUBLIC_SITE_URL") or data_dir.parent.name
    for p in problems:
        print(f"[jobs-integrity] PROBLEM {site}: {p}")
    if not problems:
        print(
            f"[jobs-integrity] {site}: OK ({state['total']} jobs, {state['published']} published)"
        )

    signature = sorted(p.split(":")[0] for p in problems)
    last_sig = previous.get("alertSignature") or []
    last_sent = float(previous.get("alertSentAt") or 0)
    now = time.time()
    if signature != last_sig or (problems and now - last_sent > REMIND_EVERY_SECONDS):
        if problems:
            body = "jobs.json integrity problems:\n" + "\n".join(f"- {p}" for p in problems)
            body += (
                "\n\nRecovery: the most recent jobs.json.bak-daily-* is in the same folder "
                "as jobs.json."
            )
            subject = f"[MedJobs] ALERT jobs.json {site}: {len(problems)} problem(s)"
        else:
            body = "jobs.json integrity is back to normal."
            subject = f"[MedJobs] jobs.json {site}: recovered"
        try:
            send_email(subject, body)
            last_sent = now
        except httpx.HTTPError as exc:
            print(f"[jobs-integrity] email failed: {exc}")

    state_path.write_text(
        json.dumps({"snapshot": state, "alertSignature": signature, "alertSentAt": last_sent}),
        encoding="utf-8",
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
