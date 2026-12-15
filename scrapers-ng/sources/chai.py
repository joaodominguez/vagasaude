"""Clinton Health Access Initiative (CHAI; health NGO): iCIMS careers site, Nigeria health posts only.

URL: https://careers-chai.icims.com/sitemap.xml -> /jobs/<id>/<slug>/job (detail pages with JobPosting JSON-LD): the same
iCIMS template as Jhpiego, so the parsing is `sources.jhpiego.parse_job` with CHAI's name.
robots.txt (checked 15/12/2026): `Disallow` only for referral/login/candidate/reminder paths; the sitemap and the job pages
are allowed. The sitemap holds ~85 global posts and does not tell the country, so every detail page is read once (>= 2 s
apart, ~3 min) and the ones that are not in Nigeria are remembered in the optional cache file (env CHAI_CACHE, id + lastmod),
which makes the next runs read only new or changed posts. Only posts whose JSON-LD country is NG and whose title is a
health or health-programme role are kept (procurement, finance, AI/IT posts are skipped). iCIMS' validThrough is an automatic
default, not a deadline: expires_at stays empty.
"""
from __future__ import annotations

import dataclasses
import json
import os
import re
from pathlib import Path

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from common.robots import RobotsGuard, polite_get_text
from sources.jhpiego import parse_job, parse_sitemap

SITEMAP = "https://careers-chai.icims.com/sitemap.xml"
COMPANY = "Clinton Health Access Initiative (CHAI)"
HEALTH_RE = re.compile(
    r"(?i)health|maternal|newborn|child|malaria|\bhiv\b|tuberculosis|\btb\b|vaccin|immuni|nutrition|clinical|medical|"
    r"pharmac|laborator|diagnostic|reproductive|oxygen|essential medicines")
SKIP_RE = re.compile(r"(?i)procurement|finance|\bhr\b|human resource|talent|compensation|\bai\b|software|helpdesk|intern(ship)?\b|administrative")


def is_health_title(title: str) -> bool:
    return bool(HEALTH_RE.search(title)) and not SKIP_RE.search(title)


def to_chai(job: JobPayload) -> JobPayload | None:
    if not is_health_title(job.title):
        return None
    jid = job.source_id.removeprefix("jhpiego-")
    return dataclasses.replace(job, company=COMPANY, source="chai", source_id=f"chai-{jid}")


def _load_cache() -> dict:
    path = os.environ.get("CHAI_CACHE")
    try:
        return json.loads(Path(path).read_text(encoding="utf-8")) if path else {}
    except (OSError, ValueError):
        return {}


def _save_cache(cache: dict) -> None:
    path = os.environ.get("CHAI_CACHE")
    if path:
        try:
            Path(path).write_text(json.dumps(cache), encoding="utf-8")
        except OSError:
            pass


class ChaiScraper(BaseScraper):
    slug = "chai"
    name = "CHAI Nigeria"

    def fetch(self) -> list[JobPayload]:
        client = HttpClient()
        guard = RobotsGuard(client)
        self.last_listings_complete = False
        jobs: list[JobPayload] = []
        cache = _load_cache()
        try:
            xml = polite_get_text(client, guard, SITEMAP)
            if not xml:
                return []
            entries = parse_sitemap(xml)
            complete = bool(entries)
            for entry in entries:
                known = cache.get(entry["id"])
                if known and known.get("lastmod") == entry["lastmod"] and known.get("ng") is False:
                    continue
                page = polite_get_text(client, guard, entry["url"])
                if page is None:
                    complete = False
                    continue
                parsed = parse_job(page, entry["url"])
                cache[entry["id"]] = {"lastmod": entry["lastmod"], "ng": parsed is not None}
                job = to_chai(parsed) if parsed else None
                if job:
                    jobs.append(job)
            self.last_listings_complete = complete
            _save_cache(cache)
        finally:
            client.close()
        return jobs
