"""ReliefWeb, Nigeria + theme Health (NGO / international jobs), FIRST PAGE ONLY.

URL: https://reliefweb.int/jobs?advanced-search=%28C175%29_%28T4595%29 (country Nigeria C175, theme Health T4595).
robots.txt (checked 08/12/2026): `Disallow: /*&page=*` (no pagination), `/search`, `/*/rss.xml`, `/core/`,
`/admin/` ... The list URL and `/job/<id>/<slug>` detail pages are NOT disallowed.
So: no RSS, no page 2 (the guard in common/robots.py would refuse it anyway), and the API (needs an appname) is not used.
Each posting is read from the detail page JobPosting JSON-LD (organisation, dates, description).
Postings that list several countries (e.g. "Ethiopia, Kenya, Nigeria") are skipped: the role is not
based in Nigeria. company = the organisation named on the posting; the apply URL is the ReliefWeb
posting (its "How to apply" text is kept in the description with e-mail addresses removed).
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

LIST_URL = "https://reliefweb.int/jobs?advanced-search=%28C175%29_%28T4595%29"
BASE = "https://reliefweb.int"

HEALTH_KEYWORDS = re.compile(
    r"(?i)health|nurs|midwi|medic|clinic|nutrition|pharm|doctor|physician|surgeon|laborator|epidemi|hiv|malaria|"
    r"immuni|vaccin|sexual|reproductive|srh|wash|psychosocial|mental|therap|dental|optom|paediatric|pediatric")


def parse_list(html: str) -> list[dict]:
    soup = BeautifulSoup(html, "lxml")
    out = []
    for art in soup.select("article.rw-river-article--job"):
        a = art.select_one(".rw-river-article__title a")
        if not a:
            continue
        countries = [c.get_text(strip=True) for c in art.select(".rw-entity-country-slug__link")]
        more = art.select_one(".rw-entity-country-slug__more")
        org = art.select_one(".rw-entity-meta__tag-value--source a")
        out.append({
            "url": urljoin(BASE, a["href"]),
            "title": a.get_text(" ", strip=True),
            "organisation": org.get_text(strip=True) if org else None,
            "countries": countries,
            "multi_country": bool(more),
        })
    return out


def parse_job(html: str, url: str, fallback_org: str | None = None) -> JobPayload | None:
    soup = BeautifulSoup(html, "lxml")
    data = None
    for sc in soup.select('script[type="application/ld+json"]'):
        try:
            obj = json.loads(sc.string or "")
        except ValueError:
            continue
        if isinstance(obj, dict) and obj.get("@type") == "JobPosting":
            data = obj
    if not data:
        return None
    # Country meta block: "Country | Nigeria" (single) vs "Countries | A | B | C".
    countries: list[str] = []
    for dl in soup.select("article dl"):
        text = dl.get_text("|", strip=True)
        m = re.search(r"Countr(?:y|ies)\|(.+?)\|Source", text)
        if m:
            countries = [c for c in m.group(1).split("|") if c]
            break
    if countries and (len(countries) > 1 or "Nigeria" not in countries):
        return None
    title = str(data["title"]).strip()
    org = (data.get("hiringOrganization") or {}).get("name") or fallback_org
    if not org:
        return None
    content = soup.select_one(".rw-article__content")
    if content is not None:
        description = html_to_text(str(content))
    else:
        description = str(data.get("description") or "")
    how_el = soup.select_one(".rw-how-to-apply")
    how = ""
    if how_el is not None:
        for h in how_el.select("h2"):
            h.decompose()
        how = html_to_text(str(how_el))
    text = clip(strip_contacts(description).strip(), 7000)
    if how:
        text += "\n\nHow to apply (from the posting):\n" + strip_contacts(how)
    keywords = ", ".join(data.get("keywords") or [])
    if not (HEALTH_KEYWORDS.search(title) or HEALTH_KEYWORDS.search(keywords)):
        return None
    state = guess_district(None, title)
    jid = re.search(r"/job/(\d+)", url)
    return JobPayload(
        title=title,
        company=str(org),
        location_district=state,
        location_concelho=None,
        profession=guess_profession(title, fallback=keywords),
        specialty=None,
        sector="ngo",
        contract_type=guess_contract(title),
        description=text,
        requirements=None,
        salary=None,
        application_url=url,
        source="reliefweb",
        source_id=f"reliefweb-{jid.group(1) if jid else url.rsplit('/', 1)[-1]}",
        published_at=str(data.get("datePosted") or "")[:10] or None,
        expires_at=str(data.get("validThrough") or "")[:10] or None,
    )


class ReliefWebScraper(BaseScraper):
    slug = "reliefweb"
    name = "ReliefWeb (Nigeria, Health)"

    def fetch(self) -> list[JobPayload]:
        client = HttpClient()
        guard = RobotsGuard(client)
        jobs: list[JobPayload] = []
        # Only page 1 is allowed: the batch is never "complete" for expiry purposes.
        self.last_listings_complete = False
        try:
            html = polite_get_text(client, guard, LIST_URL)
            if not html:
                return []
            for item in parse_list(html):
                if item["multi_country"] or item["countries"] != ["Nigeria"]:
                    continue
                page = polite_get_text(client, guard, item["url"])
                job = parse_job(page, item["url"], item["organisation"]) if page else None
                if job:
                    jobs.append(job)
        finally:
            client.close()
        return jobs
