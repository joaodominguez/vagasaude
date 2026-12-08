"""Kelina Hospital (Lagos and Abuja; private surgical hospital): careers page with Elementor accordions.

URL: https://www.kelinahospital.com/career/ (one page, no detail pages).
robots.txt (checked 08/12/2026): `User-Agent: *  Disallow:  Crawl-delay: 10` -> everything allowed, 10 s between
requests (the client uses min_interval = 10; only one page is fetched).
The page has two accordion widgets: "Open positions" (visible, titles with city) and a legacy
"Qualifications and Job Descriptions" copy that is hidden on every device (elementor-hidden-desktop/tablet/mobile).
Only the visible widget is read, so the layout duplicates are ignored; duplicate titles are removed anyway.
No dates are stated anywhere (page meta: modified 2026-04-25, which is not a vacancy date): published_at = None,
no expires_at. Phone numbers/e-mails are stripped; remuneration figures stay only inside the description text
(stated by the advert, currency not given), `salary` is left empty.
"""
from __future__ import annotations

import re

from bs4 import BeautifulSoup

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from common.normalize import guess_district, guess_profession, html_to_text, slugify
from common.robots import RobotsGuard, polite_get_text
from common.sanitize import clip, strip_contacts

URL = "https://www.kelinahospital.com/career/"
COMPANY = "Kelina Hospital"
CITIES = {"lagos": ("Lagos", "Victoria Island"), "abuja": ("Federal Capital Territory", "Gwarinpa, Abuja")}


def _clean_title(raw: str) -> tuple[str, str | None]:
    raw = re.sub(r"\s+", " ", raw).strip()
    city = None
    m = re.search(r"\s*\((Lagos|Abuja)\)\s*$", raw, re.I)
    if m:
        city = m.group(1).lower()
        raw = raw[: m.start()].strip()
    raw = raw.replace("Elect Elect Engineer", "Electrical Engineer").replace("I.T", "IT")
    raw = re.sub(r"Nephrologists$", "Nephrologist", raw)
    return raw, city


def _is_hidden(node) -> bool:
    for parent in node.parents:
        classes = " ".join(parent.get("class", []) or [])
        if "elementor-hidden-desktop" in classes and "elementor-hidden-mobile" in classes:
            return True
    return False


def parse_career(html: str) -> list[JobPayload]:
    soup = BeautifulSoup(html, "lxml")
    jobs: list[JobPayload] = []
    seen: set[str] = set()
    for item in soup.select(".elementor-accordion-item"):
        if _is_hidden(item):
            continue
        title_el = item.select_one(".elementor-accordion-title")
        content = item.select_one(".elementor-tab-content")
        if not title_el or not content:
            continue
        title, city_key = _clean_title(title_el.get_text(" ", strip=True))
        if not title:
            continue
        text = strip_contacts(html_to_text(str(content)))
        if not city_key:
            m = re.search(r"(?i)\blocation\b\W*(Lagos|Abuja)", text)
            city_key = m.group(1).lower() if m else None
        state, city = CITIES.get(city_key, ("Nigeria", None))
        sid = f"kelina-{slugify(title)}-{city_key or 'any'}"
        if sid in seen:
            continue
        seen.add(sid)
        req = None
        m = re.search(r"(?is)(?:qualifications?|to be eligible)[^\n]*\n(.+)", text)
        if m:
            req = clip(m.group(1).strip(), 1500)
        jobs.append(JobPayload(
            title=title,
            company=COMPANY,
            location_district=state,
            location_concelho=city,
            profession=guess_profession(title),
            specialty=None,
            sector="private",
            contract_type=None,
            description=clip(text, 6000),
            requirements=req,
            salary=None,
            application_url=URL,
            source="kelina",
            source_id=sid,
            published_at=None,
        ))
    return jobs


class KelinaScraper(BaseScraper):
    slug = "kelina"
    name = "Kelina Hospital"

    def fetch(self) -> list[JobPayload]:
        client = HttpClient(min_interval=10.0)  # robots.txt Crawl-delay: 10
        try:
            html = polite_get_text(client, RobotsGuard(client), URL)
            return parse_career(html) if html else []
        finally:
            client.close()
