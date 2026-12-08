"""Lily Hospitals (Warri, Benin, Port Harcourt; private hospital group, Delta State).

URL: https://lilyhospitals.com/careers/ ("Available Opportunities": title, city, "Apply").
robots.txt (checked 08/12/2026): `User-agent: *  Disallow: /wp-admin/  Allow: /wp-admin/admin-ajax.php`.
/careers/ is allowed. The page lists no dates and no requirements, so published_at/expires_at are
None and the description only states what the page states. The page's contact e-mail/phones are not
copied; the apply URL is the careers page itself.
"""
from __future__ import annotations

from bs4 import BeautifulSoup

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from common.normalize import guess_district, guess_profession, slugify
from common.robots import RobotsGuard, polite_get_text

URL = "https://lilyhospitals.com/careers/"
COMPANY = "Lily Hospitals"


def parse_careers(html: str) -> list[JobPayload]:
    soup = BeautifulSoup(html, "lxml")
    heading = soup.find(lambda t: t.name in ("h1", "h2", "h3") and "Available Opportunities" in t.get_text())
    if not heading:
        return []
    texts: list[str] = []
    for p in heading.find_all_next("p"):
        text = p.get_text(" ", strip=True)
        if text.lower().startswith("subscribe"):
            break
        if text:
            texts.append(text)
    jobs: list[JobPayload] = []
    seen: set[str] = set()
    for i, text in enumerate(texts):
        if text.lower() != "apply" or i < 2:
            continue
        title, city = texts[i - 2], texts[i - 1]
        source_id = f"lily-{slugify(title)}-{slugify(city)}"
        if source_id in seen:
            continue
        seen.add(source_id)
        state = guess_district(city)
        description = (
            f"Lily Hospitals is recruiting a {title} for its {city} hospital"
            + (f" ({state})" if state != "Nigeria" else "")
            + ". The careers page lists the post without further details: "
            "check the requirements and how to apply on the official Lily Hospitals careers page."
        )
        jobs.append(JobPayload(
            title=title,
            company=COMPANY,
            location_district=state,
            location_concelho=city,
            profession=guess_profession(title),
            specialty=None,
            sector="private",
            contract_type=None,
            description=description,
            requirements=None,
            salary=None,
            application_url=URL,
            source="lily-hospitals",
            source_id=source_id,
            published_at=None,
        ))
    return jobs


class LilyScraper(BaseScraper):
    slug = "lily-hospitals"
    name = "Lily Hospitals"

    def fetch(self) -> list[JobPayload]:
        client = HttpClient()
        try:
            html = polite_get_text(client, RobotsGuard(client), URL)
            return parse_careers(html) if html else []
        finally:
            client.close()
