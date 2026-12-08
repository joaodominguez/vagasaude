"""Cedarcrest Hospitals (Abuja, private): job-board plugin on the hospital website.

URL: https://cedarcresthospitals.com/find-jobs/ -> detail pages /jobs/<slug>/ (JobPosting JSON-LD).
robots.txt (checked 08/12/2026): `User-agent: *` with an empty rule set (everything allowed;
the sitemap line points to another host and is not used).
The plugin's category list is generic (Engineering, Marketing, ...): hospital non-clinical posts are
accepted and classified by title (profession "Other" / "Health Administration & Management").
Remote posts get state "Nigeria". The page shows "N jobs found": the batch is complete when every
listed job was read (the "Load more" button is JS and is not used).
"""
from __future__ import annotations

import json
import re
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from common.normalize import guess_contract, guess_district, guess_profession, html_to_text
from common.robots import RobotsGuard, polite_get_text
from common.sanitize import clip, strip_contacts

LIST_URL = "https://cedarcresthospitals.com/find-jobs/"
COMPANY = "Cedarcrest Hospitals"


def parse_list(html: str) -> tuple[list[str], int | None]:
    soup = BeautifulSoup(html, "lxml")
    urls: list[str] = []
    for a in soup.find_all("a", href=True):
        href = urljoin(LIST_URL, a["href"])
        if re.search(r"/jobs/[^/]+/?$", href) and href not in urls:
            urls.append(href)
    m = re.search(r"(\d+)\s+jobs?\s+found", soup.get_text(" ", strip=True))
    return urls, int(m.group(1)) if m else None


def parse_job(html: str, url: str) -> JobPayload | None:
    soup = BeautifulSoup(html, "lxml")
    data = None
    for sc in soup.select('script[type="application/ld+json"]'):
        try:
            obj = json.loads(sc.string or "")
        except ValueError:
            continue
        for item in obj if isinstance(obj, list) else [obj]:
            if isinstance(item, dict) and item.get("@type") == "JobPosting":
                data = item
    if not data or not data.get("title"):
        return None
    title = str(data["title"]).strip()
    description = strip_contacts(html_to_text(str(data.get("description", "")).replace("\r\n", "<br>")))
    loc = data.get("jobLocation")
    city = None
    if isinstance(loc, dict):
        addr = loc.get("address") or {}
        city = addr.get("addressLocality") if isinstance(addr, dict) else None
    state = guess_district(city) if city else "Nigeria"
    slug = url.rstrip("/").rsplit("/", 1)[-1]
    posted = str(data.get("datePosted") or "")[:10] or None
    valid = str(data.get("validThrough") or "")[:10] or None
    return JobPayload(
        title=title,
        company=COMPANY,
        location_district=state,
        location_concelho=city,
        profession=guess_profession(title),
        specialty=None,
        sector="private",
        contract_type=guess_contract(str(data.get("employmentType") or "")),
        description=clip(description, 6000),
        requirements=None,
        salary=None,
        application_url=url,
        source="cedarcrest",
        source_id=f"cedarcrest-{slug}",
        published_at=posted,
        expires_at=valid,
    )


class CedarcrestScraper(BaseScraper):
    slug = "cedarcrest"
    name = "Cedarcrest Hospitals"

    def fetch(self) -> list[JobPayload]:
        client = HttpClient()
        guard = RobotsGuard(client)
        self.last_listings_complete = False
        jobs: list[JobPayload] = []
        try:
            html = polite_get_text(client, guard, LIST_URL)
            if not html:
                return []
            urls, total = parse_list(html)
            for url in urls:
                page = polite_get_text(client, guard, url)
                job = parse_job(page, url) if page else None
                if job:
                    jobs.append(job)
            self.last_listings_complete = total is not None and len(jobs) == total
        finally:
            client.close()
        return jobs
