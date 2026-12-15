"""EHA Clinics (eHealth Africa's clinic network: Abuja, Kano, Lagos; private clinics): Odoo `website_hr_recruitment` site.

URLs: https://erp.eha.ng/jobs (list, with the publication date of each post) and /jobs/detail/<slug>-<id> (full advert).
robots.txt (checked 15/12/2026): `User-agent: *  Allow: /social_instagram/`, `Disallow: /appointment$|?|/page/`
(+ sitemap); /jobs is allowed. 1 list page + 1 detail page per health post, >= 2 s apart.
Only health roles are kept (doctor, nurse, pharmacist, laboratory, dental, clinical QA...); supply-chain, finance and
client-acquisition posts are skipped. The advert states the monthly gross pay in the text ("Remuneration"), which is kept
inside the description; `salary` stays empty. No deadline is published: expires_at is empty. The same Odoo template is
used by The Bridge Clinic (erp.thebridgeclinic.com/jobs, empty today); add it to TENANTS if it starts listing posts and its
robots.txt allows /jobs.
"""
from __future__ import annotations

import re
from datetime import datetime
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from common.normalize import DEFAULT_DISTRICT, guess_contract, guess_district, guess_profession, html_to_text
from common.robots import RobotsGuard, polite_get_text
from common.sanitize import clip, strip_contacts

TENANTS = [{"base": "https://erp.eha.ng", "company": "EHA Clinics", "sector": "private"}]
HEALTH_RE = re.compile(
    r"(?i)doctor|physician|medical|nurs|midwi|pharmac|laborator|dental|dentist|clinical|clinic\b|radiograph|"
    r"physiotherap|optometr|health|quality assurance|practice")
SKIP_RE = re.compile(r"(?i)supply chain|procurement|finance|account|client acquisition|sales|marketing|\bit\b|software")


def parse_list(html: str, base: str) -> list[dict]:
    soup = BeautifulSoup(html, "lxml")
    out: list[dict] = []
    seen: set[str] = set()
    for a in soup.select('a[href*="/jobs/detail/"]'):
        href = a["href"]
        if href in seen:
            continue
        seen.add(href)
        row = a.find_parent("li") or a.parent
        stamp = row.select_one('i[title="Publication date"]')
        published = None
        if stamp is not None and stamp.parent is not None:
            m = re.search(r"(\d{1,2})/(\d{1,2})/(\d{4})", stamp.parent.get_text(" ", strip=True))
            if m:
                published = f"{m.group(3)}-{int(m.group(1)):02d}-{int(m.group(2)):02d}"
        out.append({"url": urljoin(base, href), "title": a.get_text(" ", strip=True), "published_at": published})
    return out


def is_health(title: str) -> bool:
    return bool(HEALTH_RE.search(title)) and not SKIP_RE.search(title)


def parse_detail(html: str, entry: dict, tenant: dict) -> JobPayload | None:
    soup = BeautifulSoup(html, "lxml")
    wrap = soup.select_one("#wrap")
    if wrap is None:
        return None
    title_el = wrap.select_one("h1")
    title = re.sub(r"\s+", " ", title_el.get_text(" ", strip=True)).strip() if title_el else entry["title"]
    body = None
    for section in wrap.find_all("section", recursive=False):
        col = section.select_one(".col-lg-8")
        if col is not None and len(col.get_text(strip=True)) > 400:
            body = col
            break
    if body is None:
        return None
    description = strip_contacts(html_to_text(str(body)))
    place_el = wrap.select_one("section.s_cover h4")
    place = re.sub(r"\s*,\s*", ", ", place_el.get_text(" ", strip=True)) if place_el else ""
    city = place.split(",")[0].strip() or None
    # The cover address is sometimes the clinic's default city ("Medical Doctor - Abuja" says Kano): the title suffix wins.
    suffix = re.search(r"[-\u2013\u2014]\s*([A-Za-z ]+?)\s*$", title)
    if suffix and guess_district(suffix.group(1)) != DEFAULT_DISTRICT:
        city = place = suffix.group(1).strip()
        # The city goes to the location, not the title: "Medical Doctor - Kano" -> "Medical Doctor" in Kano, the same
        # title aggregators use, so the dedupe hash (title + employer + state) matches and their copy becomes a duplicate.
        title = title[: suffix.start()].strip(" -\u2013\u2014") or title
    slug = entry["url"].rstrip("/").rsplit("/", 1)[-1]
    return JobPayload(
        title=title,
        company=tenant["company"],
        location_district=guess_district(city, place),
        location_concelho=city,
        profession=guess_profession(title, fallback=description[:300]),
        specialty=None,
        sector=tenant["sector"],
        contract_type=guess_contract(title + " " + description[:400]),
        description=clip(description, 8000),
        requirements=None,
        salary=None,
        application_url=entry["url"],
        source="eha-clinics",
        source_id=f"eha-{slug}",
        published_at=entry.get("published_at"),
        expires_at=None,
    )


class EhaClinicsScraper(BaseScraper):
    slug = "eha-clinics"
    name = "EHA Clinics"

    def fetch(self) -> list[JobPayload]:
        client = HttpClient()
        guard = RobotsGuard(client)
        jobs: list[JobPayload] = []
        self.last_listings_complete = False
        try:
            complete = True
            for tenant in TENANTS:
                html = polite_get_text(client, guard, f"{tenant['base']}/jobs")
                if not html:
                    complete = False
                    continue
                for entry in parse_list(html, tenant["base"]):
                    if not is_health(entry["title"]):
                        continue
                    page = polite_get_text(client, guard, entry["url"])
                    if page is None:
                        complete = False
                        continue
                    job = parse_detail(page, entry, tenant)
                    if job:
                        jobs.append(job)
            self.last_listings_complete = complete
        finally:
            client.close()
        return jobs
