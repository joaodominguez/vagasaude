"""National Orthopaedic Hospital, Igbobi (Lagos): federal public hospital, "2026 External Advert".

URL: https://www.nohlagos.gov.ng/vacancy/ (one HTML page: code, post, salary grade, requirements).
robots.txt (checked 08/12/2026): `User-agent: *  Allow: /` (sitemap only). Fetching /vacancy/ is allowed.
Salary grade (CONMESS / CONHESS) goes in the description; no naira amount is invented.
`expires_at` comes from the "Applications close on <date>" sentence, `published_at` from the
"Signed: Management · <date>" line.
"""
from __future__ import annotations

import re
from datetime import datetime

from bs4 import BeautifulSoup

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from common.normalize import guess_profession
from common.robots import RobotsGuard, polite_get_text
from common.sanitize import strip_contacts

URL = "https://www.nohlagos.gov.ng/vacancy/"
COMPANY = "National Orthopaedic Hospital, Igbobi"


def _date(text: str) -> str | None:
    m = re.search(r"(\d{1,2})\s+([A-Z][a-z]+)\s+(\d{4})", text or "")
    if not m:
        return None
    try:
        return datetime.strptime(f"{m.group(1)} {m.group(2)} {m.group(3)}", "%d %B %Y").strftime("%Y-%m-%d")
    except ValueError:
        return None


def parse_vacancies(html: str) -> list[JobPayload]:
    soup = BeautifulSoup(html, "lxml")
    page_text = soup.get_text(" ", strip=True)
    close = re.search(r"Applications close(?: on)?\s+(\d{1,2}\s+[A-Z][a-z]+\s+\d{4})", page_text)
    close_text = close.group(1) if close else None
    expires = _date(close_text) if close_text else None
    signed = re.search(r"Signed:\s*Management\s*[·\-]\s*(\d{1,2}\s+[A-Z][a-z]+\s+\d{4})", page_text)
    published = _date(signed.group(1)) if signed else None
    jobs: list[JobPayload] = []
    for card in soup.select("article.vacancy-card"):
        ref_el, title_el, salary_el = card.select_one(".vacancy-ref"), card.find("h3"), card.select_one(".salary")
        if not (ref_el and title_el):
            continue
        ref = ref_el.get_text(strip=True)
        title = title_el.get_text(" ", strip=True)
        grade = salary_el.get_text(" ", strip=True) if salary_el else ""
        req_el = card.select_one("details p")
        requirements = strip_contacts(req_el.get_text(" ", strip=True)) if req_el else None
        grade_label = re.sub(r"^(CON(?:MESS|HESS))\s*(\d)$", r"\1 0\2", grade) if grade else ""
        parts = [f"{title} at {COMPANY}, Lagos. Federal public service appointment (advert ref. {ref})."]
        if grade_label:
            parts.append(f"Salary grade: {grade_label} (federal public service salary structure).")
        if requirements:
            parts.append(f"Requirements: {requirements}")
        if close_text:
            parts.append(f"Applications close on {close_text}.")
        jobs.append(JobPayload(
            title=title,
            company=COMPANY,
            location_district="Lagos",
            location_concelho="Igbobi, Lagos",
            profession=guess_profession(title),
            specialty=None,
            sector="public",
            contract_type=None,
            description="\n\n".join(parts),
            requirements=requirements,
            salary=None,
            application_url=f"{URL}#application-form",
            source="nohil",
            source_id=f"nohil-2026-{ref.replace('/', '-').lower()}",
            published_at=published,
            expires_at=expires,
        ))
    return jobs


class NohilScraper(BaseScraper):
    slug = "nohil"
    name = "National Orthopaedic Hospital, Igbobi"

    def fetch(self) -> list[JobPayload]:
        client = HttpClient()
        try:
            html = polite_get_text(client, RobotsGuard(client), URL)
            return parse_vacancies(html) if html else []
        finally:
            client.close()
