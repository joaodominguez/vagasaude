"""Jobberman (Nigeria): health jobs, full adverts only. Written permission from Jobberman to the owner, 09/12/2026.

Categories read: https://www.jobberman.com/jobs/healthcare (industry) and /jobs/medical-pharmaceutical (job function),
newest first, pages 1-10 as robots.txt allows, + each job page /listings/<slug> (JSON-LD JobPosting + "Job summary").
Crawl, cache and robots notes: sources/_jobberman_core.py (same file as schooljobs.ng). Runs on the server (honest
User-Agent, robots.txt checked by RobotsGuard, >= 3 s between requests).
Kept: the same health rule as MyJobMag (sources/myjobmag.py `is_health_job`: no "Other" professions such as sales;
health employers; clinical posts elsewhere), minus HSE/sales/marketing titles, and management/support posts only at a
care provider (Jobberman's Healthcare industry also holds funeral homes and pharma sales). Full adverts only (summary + description >= MIN_TEXT characters), without
e-mails or phones; Jobberman's own outsourcing posts and employers that are already direct sources are skipped
("Anonymous Employer" is kept: the site never makes an employer page for it). You apply on the Jobberman job page.
Env JOBBERMAN_CACHE: cache file (the whole cache is sent on every run, so a job that leaves it expires on the site).
"""
from __future__ import annotations

import os
import re
from datetime import datetime, timezone

import httpx

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from common.normalize import guess_district, guess_profession, html_to_text
from common.robots import RobotsGuard
from common.sanitize import clip, strip_contacts
from . import _jobberman_core as core
from .myjobmag import DIRECT_EMPLOYERS, GOVERNMENT, is_health_job

SOURCE = "jobberman"
CATEGORIES = ["healthcare", "medical-pharmaceutical"]
MIN_TEXT = 400
HIDDEN_EMPLOYER = re.compile(r"(?i)\bjobberman\b")
# Jobberman's Healthcare industry is broad (funeral homes, pharma sales, HSE): these titles are not care jobs, and
# management/support posts only count at a care provider (employer name or summary).
NON_CARE_TITLE = re.compile(r"(?i)\b(hse|qhse|health,? safety|safety officer|sales|marketing|marketer|growth|"
                            r"business development|brand|lead generation|outbound|client outreach|customer (?:experience|operations|service)|"
                            r"data entry|area manager|virtual assistant|medical rep\w*|representative)\b")
CARE_PROVIDER = re.compile(r"(?i)\b(hospitals?|clinics?|medical|health\w*|pharm\w*|diagnostic\w*|laborator\w*|"
                           r"dental|eye|maternity|nursing|wellness|care)\b")
NGO = re.compile(r"(?i)\b(foundation|initiative|m[ée]decins|msf|ngo|non-?profit|charity|relief|save the children|"
                 r"caritas|ihvn|apin|unicef|world health organi[sz]ation)\b")
# Jobberman industry -> the MyJobMag industry names used by is_health_job
INDUSTRY = {"Healthcare": "Healthcare / Medical", "Education": "Education / Teaching"}
CONTRACT = {"PART_TIME": "Part-time", "CONTRACTOR": "Contract", "TEMPORARY": "Temporary", "INTERN": "Internship",
            "VOLUNTEER": "Volunteer"}


def advert_text(raw: dict) -> str:
    summary = (raw.get("summary") or "").strip()
    desc = html_to_text(raw.get("description") or "").strip()
    text = desc if not summary or summary in desc else f"{summary}\n\n{desc}"
    return strip_contacts(text).strip()


def _as_myjobmag(raw: dict) -> dict:
    industry = raw.get("industry") or ""
    if industry.startswith("NGO"):
        industry = "NGO / Non-Profit"
    elif raw.get("category") == "Medical & Pharmaceutical" and industry not in INDUSTRY:
        industry = "Healthcare / Medical"
    return {"position": raw.get("title") or "", "industry": INDUSTRY.get(industry, industry),
            "description": advert_text(raw)}


def accept(raw: dict) -> bool:
    company = raw.get("company") or ""
    if not (raw.get("id") and raw.get("title") and company):
        return False
    if HIDDEN_EMPLOYER.search(company) or DIRECT_EMPLOYERS.search(company):
        return False
    title = raw.get("title") or ""
    if NON_CARE_TITLE.search(title) or len(advert_text(raw)) < MIN_TEXT or not is_health_job(_as_myjobmag(raw)):
        return False
    if guess_profession(title) == "Health Administration & Management":
        return bool(CARE_PROVIDER.search(f"{company} {(raw.get('summary') or '')[:400]}"))
    return True


def want_card(card: dict) -> bool:
    """Skip the job page of titles that can never pass (sales, marketing...): fewer requests."""
    return guess_profession(card.get("title") or "") != "Other"


def salary_of(raw: dict) -> str | None:
    lo, hi = raw.get("salary_min"), raw.get("salary_max")
    if not (lo or hi):
        return None
    cur = raw.get("salary_currency") or "NGN"
    per = {"MONTH": " per month", "YEAR": " per year", "WEEK": " per week", "DAY": " per day", "HOUR": " per hour"}.get(
        (raw.get("salary_unit") or "").upper(), "")
    amount = f"{lo:,.0f}-{hi:,.0f}" if lo and hi and hi != lo else f"{(hi or lo):,.0f}"
    return f"{cur} {amount}{per}"


def sector_of(raw: dict) -> str:
    company = raw.get("company") or ""
    if (raw.get("industry") or "").startswith("NGO") or NGO.search(company):
        return "ngo"
    if (raw.get("industry") or "") == "Government" or GOVERNMENT.search(company):
        return "public"
    return "private"


def to_payload(raw: dict) -> JobPayload:
    title = raw["title"]
    state = raw.get("state") or ""
    extra = []
    months = raw.get("months_experience")
    if months:
        extra.append(f"Experience: {months // 12} years" if months % 12 == 0 else f"Experience: {months} months")
    for label, value in (("Minimum qualification", raw.get("education")), ("Level", raw.get("level"))):
        if value:
            extra.append(f"{label}: {value}")
    body = clip(advert_text(raw), 9000)
    if extra:
        body += "\n\n" + "\n".join(extra)
    posted = core.parse_when(raw.get("date_posted", ""))
    end = core.expiry_of(raw)
    return JobPayload(
        title=title,
        company=raw["company"],
        location_district=guess_district(None, None if state.lower() in ("", "nigeria", "remote") else state),
        location_concelho=None,
        profession=guess_profession(title),
        specialty=None,
        sector=sector_of(raw),
        contract_type=CONTRACT.get(core.first_text(raw.get("employment_type")).upper()),
        description=body,
        requirements=None,
        salary=salary_of(raw),
        application_url=raw["url"],
        source=SOURCE,
        source_id=f"jobberman-{raw['id']}",
        published_at=posted.isoformat() if posted else None,
        expires_at=end.date().isoformat() if end else None,
    )


def _getter(client: HttpClient, guard: RobotsGuard):
    def get(url: str) -> tuple[int, str, str]:
        if not guard.allowed(url):
            print(f"[jobberman] robots.txt disallows {url}: skipped")
            return 0, url, ""
        try:
            client._throttle()
            response = client.client.get(url)
            return response.status_code, str(response.url), response.text
        except httpx.HTTPError as exc:
            print(f"[jobberman] {url}: {exc}")
            return 0, url, ""
    return get


class JobbermanScraper(BaseScraper):
    slug = SOURCE
    name = "Jobberman (health)"

    def fetch(self) -> list[JobPayload]:
        cache_path = os.environ.get("JOBBERMAN_CACHE")
        cache = core.load_cache(cache_path)
        # Without a cache file the batch is only what this run read: never expire the others on that basis.
        self.last_listings_complete = cache is not None and bool(cache_path)
        client = HttpClient(min_interval=3.0)
        try:
            cache, stats = core.crawl(_getter(client, RobotsGuard(client)), CATEGORIES, cache or {},
                                      datetime.now(timezone.utc), want_card=want_card)
        finally:
            client.close()
        print(f"[jobberman] {stats} cached={len(cache)}")
        if stats["pages"] and stats["cards"] == 0:
            self.last_listings_complete = False  # category pages unreadable this run: expire nothing
        core.save_cache(cache_path, cache)
        return [to_payload(v["raw"]) for v in cache.values() if accept(v["raw"])]
