"""Jhpiego (Johns Hopkins affiliate; NGO): iCIMS careers site, Nigeria posts only.

URL: https://jobs-jhpiego.icims.com/sitemap.xml -> /jobs/<id>/<slug>/job (detail pages with JobPosting JSON-LD).
robots.txt (checked 08/12/2026): `User-agent: *` Disallow only for /jobs/*referral, /jobs/referral, /jobs/*login,
/jobs/login, /jobs/*candidate, /jobs/candidate, /jobs/reminder, /connect, /connect/*interest|resume (sitemap declared).
The sitemap and the detail pages are allowed. The detail pages are fetched one by one, >= 2 s apart.
Only posts whose JSON-LD location country is NG are kept (country, not the word "Nigeria" in the title:
"Sr. Program Manager, Nigeria" is US-based and is skipped). The sitemap lists ~70 global posts, so an optional
cache (env JHPIEGO_CACHE, JSON file) remembers the non-Nigeria ones by id + lastmod and skips them next time.
iCIMS' `validThrough` is an automatic one-year default, not a real deadline: expires_at is left empty.
"""
from __future__ import annotations

import json
import os
import re
from pathlib import Path
from urllib.parse import unquote

from bs4 import BeautifulSoup

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from common.normalize import guess_contract, guess_district, guess_profession, html_to_text
from common.robots import RobotsGuard, polite_get_text
from common.sanitize import clip, strip_contacts

SITEMAP = "https://jobs-jhpiego.icims.com/sitemap.xml"
COMPANY = "Jhpiego"


def parse_sitemap(xml: str) -> list[dict]:
    soup = BeautifulSoup(xml, "xml")
    out = []
    for url in soup.find_all("url"):
        loc = url.find("loc")
        m = re.search(r"/jobs/(\d+)/", loc.get_text(strip=True)) if loc else None
        if not m:
            continue
        lastmod = url.find("lastmod")
        out.append({"id": m.group(1), "url": loc.get_text(strip=True), "lastmod": lastmod.get_text(strip=True) if lastmod else None})
    return out


def parse_job(html: str, url: str) -> JobPayload | None:
    """Return a JobPayload for a Nigeria post, None for any other country."""
    soup = BeautifulSoup(html, "lxml")
    data = None
    for sc in soup.select('script[type="application/ld+json"]'):
        try:
            obj = json.loads(sc.string or "")
        except ValueError:
            continue
        if isinstance(obj, dict) and obj.get("@type") == "JobPosting":
            data = obj
    if not data or not data.get("title"):
        return None
    locations = data.get("jobLocation") or []
    if isinstance(locations, dict):
        locations = [locations]
    ng = [l.get("address", {}) for l in locations if (l.get("address", {}) or {}).get("addressCountry") == "NG"]
    if not ng:
        return None
    city = ng[0].get("addressLocality")
    city = None if not city or city.upper() == "UNAVAILABLE" else city
    region = ng[0].get("addressRegion")
    region = None if not region or region.upper() == "UNAVAILABLE" else region
    title = str(data["title"]).strip()
    description = strip_contacts(html_to_text(str(data.get("description") or "")).replace("\u2022", "\n- "))
    jid = re.search(r"/jobs/(\d+)/", url)
    return JobPayload(
        title=title,
        company=COMPANY,
        location_district=guess_district(city, region),
        location_concelho=city,
        profession=guess_profession(title),
        specialty=None,
        sector="ngo",
        contract_type=guess_contract(title),
        description=clip(description, 8000),
        requirements=None,
        salary=None,
        application_url=str(data.get("url") or url),
        source="jhpiego",
        source_id=f"jhpiego-{jid.group(1) if jid else unquote(url)}",
        published_at=str(data.get("datePosted") or "")[:10] or None,
        expires_at=None,
    )


def _load_cache() -> dict:
    path = os.environ.get("JHPIEGO_CACHE")
    if not path:
        return {}
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _save_cache(cache: dict) -> None:
    path = os.environ.get("JHPIEGO_CACHE")
    if path:
        try:
            Path(path).write_text(json.dumps(cache), encoding="utf-8")
        except OSError:
            pass


class JhpiegoScraper(BaseScraper):
    slug = "jhpiego"
    name = "Jhpiego Nigeria"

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
                job = parse_job(page, entry["url"])
                cache[entry["id"]] = {"lastmod": entry["lastmod"], "ng": job is not None}
                if job:
                    jobs.append(job)
            self.last_listings_complete = complete
            _save_cache(cache)
        finally:
            client.close()
        return jobs
