"""Society for Family Health (SFH Nigeria; public-health NGO): Zoho Recruit career site.

URL: https://sfhnigeria.zohorecruit.com/jobs/Careers (one page; apply URL /jobs/Careers/<id> on the same host).
robots.txt (checked 15/12/2026): Zoho's global file, `User-agent: *` Allow: /jobs, /jobs/, /jobs/*; Disallow only for
authenticated paths. The list page embeds every posting, with the full description, as HTML-escaped JSON in
`<input id="jobs" value="...">`, so a single request is enough (no detail pages).
Filters: only posts with a stated opening date in the last 45 days (the career site keeps old and undated posts that
are no longer advertised); only health roles (clinical / prevention-care-treatment / laboratory / case management /
service delivery / quality of care / reproductive health / health programme technical roles; programme leadership — state team lead,
programme manager, programme adviser — since 16/12/2026); finance, legal, audit,
treasury, communications, data, M&E and supply-chain posts are skipped. No deadline is published: expires_at is empty.
"""
from __future__ import annotations

import json
import re
from datetime import date, datetime, timedelta, timezone

from bs4 import BeautifulSoup

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from common.normalize import DEFAULT_DISTRICT, guess_contract, guess_district, guess_profession, html_to_text
from common.robots import RobotsGuard, polite_get_text
from common.sanitize import clip, strip_contacts

HOST = "https://sfhnigeria.zohorecruit.com"
URL = f"{HOST}/jobs/Careers"
COMPANY = "Society for Family Health (SFH)"
MAX_AGE_DAYS = 45

INCLUDE_RE = re.compile(
    r"(?i)prevention|care\s*(&|and)\s*treatment|\bpct\b|laborator|case management|service delivery|quality of care|"
    r"aysrh|reproductive|\bhiv\b|malaria|\btb\b|clinical|nurs|pharmac|midwi|health|nutrition|immuni|\bkvp\b")
EXCLUDE_RE = re.compile(
    r"(?i)financ|treasury|audit|legal|compliance|communication|database|data\b|digital|\bm\s*&\s*e\b|monitoring|strategic information|"
    r"supply chain|logistics|procurement|\bhr\b|human resource|youth innovation|demand generation|gender|archiving|sbc")


# SFH's programme leadership posts (Global Fund HIV/TB/malaria grants, 16/12/2026: «State Team Lead», «Programme
# Manager», «Technical Adviser, Programme») run health programmes in the states, so they count as health roles.
PROGRAMME_RE = re.compile(r"(?i)^(state team lead|programme manager|program manager|technical adviser,?\s*programme)\b")


def is_health_title(title: str) -> bool:
    if EXCLUDE_RE.search(title):
        return False
    return bool(INCLUDE_RE.search(title) or PROGRAMME_RE.search(title.strip()))


def _location(item: dict) -> tuple[str, str | None]:
    """One state -> that state (+ city when single); several states/cities -> Nigeria-wide (the text lists them)."""
    tokens = [t.strip() for key in ("State", "City") for t in str(item.get(key) or "").split(",") if t.strip()]
    districts = {guess_district(t) for t in tokens} - {DEFAULT_DISTRICT}
    cities = [t.strip() for t in str(item.get("City") or "").split(",") if t.strip()]
    if len(districts) == 1:
        return districts.pop(), cities[0] if len(cities) == 1 else None
    return DEFAULT_DISTRICT, None


def parse_jobs(html: str, today: date | None = None) -> list[JobPayload]:
    today = today or datetime.now(timezone.utc).date()
    node = BeautifulSoup(html, "lxml").select_one("input#jobs")
    if node is None or not node.get("value"):
        return []
    try:
        items = json.loads(node["value"])
    except ValueError:
        return []
    jobs: list[JobPayload] = []
    seen: set[str] = set()
    for item in items:
        title = re.sub(r"\s+", " ", str(item.get("Posting_Title") or "")).strip()
        job_id = str(item.get("id") or "")
        opened = str(item.get("Date_Opened") or "")[:10]
        if not title or not job_id or job_id in seen or str(item.get("Publish")) == "False":
            continue
        try:
            opened_on = date.fromisoformat(opened)
        except ValueError:
            continue  # undated posts are not advertised any more
        if opened_on < today - timedelta(days=MAX_AGE_DAYS) or not is_health_title(title):
            continue
        description = strip_contacts(html_to_text(str(item.get("Job_Description") or "")))
        if len(description) < 400:
            continue
        seen.add(job_id)
        district, city = _location(item)
        jobs.append(JobPayload(
            title=title,
            company=COMPANY,
            location_district=district,
            location_concelho=city,
            profession=guess_profession(title, fallback=description[:300]),
            specialty=None,
            sector="ngo",
            contract_type=guess_contract(str(item.get("Job_Type") or "")),
            description=clip(description, 8000),
            requirements=None,
            salary=None,
            application_url=f"{URL}/{job_id}",
            source="sfh",
            source_id=f"sfh-{job_id}",
            published_at=opened,
            expires_at=None,
        ))
    return jobs


class SfhScraper(BaseScraper):
    slug = "sfh"
    name = "Society for Family Health (Nigeria)"

    def fetch(self) -> list[JobPayload]:
        client = HttpClient()
        guard = RobotsGuard(client)
        try:
            html = polite_get_text(client, guard, URL)
            return parse_jobs(html) if html else []
        finally:
            client.close()
