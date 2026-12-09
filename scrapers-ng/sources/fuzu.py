"""Fuzu (Pan-African job board): Nigerian "Medical, health" jobs, full adverts only.

Permission: Fuzu's terms (§12) forbid automated collection without their consent; Fuzu gave the owner that consent on
09/12/2026 (as Ninacare did for the Italian site). Fuzu has no feed or API for partners, so we read what a visitor's
browser reads: the category page https://www.fuzu.com/nigeria/job/medical-health and the JSON it loads page by page
(/api/v1/browse/page_info?path=/nigeria/job/<category>&filters[country_id]=165&page=N, 10 jobs per page, open jobs
first). Cloudflare challenges the server and plain HTTP clients from the Mac, so this source runs only from the Mac in
a normal Brave window (common/brave_cdp.py, run-off-vps.sh; it sits in DISABLED_SCRAPERS so `--source all` on the
server skips it) at a person's pace (5-9 s between pages), stops at the first page with only closed jobs and never
tries to get past a challenge (BraveBlocked -> the run fails, nothing expires). If the challenge starts blocking Brave
too, the fix is to ask Fuzu for a feed or to let the server IP through.

Published: full advert text (HTML -> text, no e-mails or phones), Fuzu's requirement fields, campaign start
(published_at) and end (expires_at, only when it looks like a closing date: see MIN_DEADLINE_DAYS). The apply link is
the job page on Fuzu (as the partner asked for Ninacare).
Not published: closed jobs, jobs that hide the employer, adverts under MIN_TEXT characters, templated notices (the same
text under 3+ titles of one employer), employers whose own careers page is already a source, non-clinical posts of
non-health employers listed in the category.
Same collector as schooljobs.ng (vagaeducacao/wt-ng/scrapers-ng/sources/fuzu.py); only the category and filter differ.
Env FUZU_FROM=<file>: parse a saved collection (JSON list of jobs) instead of opening Brave (tests, dry runs);
FUZU_SAVE=<file>: save the raw collection.
"""
from __future__ import annotations

import json
import math
import os
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

from common.models import BaseScraper, JobPayload
from common.normalize import guess_contract, guess_district, guess_profession, html_to_text
from common.sanitize import clip, strip_contacts
from .myjobmag import CLINICAL, DIRECT_EMPLOYERS, GOVERNMENT

SOURCE = "fuzu"
SITE = "https://www.fuzu.com"
CATEGORY = "medical-health"
COUNTRY_ID = 165  # Nigeria
MAX_PAGES = 15      # 150 jobs: far above the ~31 open health jobs of December 2026
MIN_TEXT = 400      # characters of advert text for a "full advert"
MAX_CAMPAIGN_DAYS = 120
# Fuzu often lists a job for a 1-7 day "campaign" that it renews: such an end is Fuzu's listing window, not the
# employer's closing date, so it is only published as a closing date when the campaign is at least this long.
MIN_DEADLINE_DAYS = 14
TEMPLATED_MIN = 3    # same text under this many titles of one employer = a recruitment notice split per post
HEALTH_INDUSTRIES = {"Health care, medical"}
NGO = re.compile(r"(?i)\b(management sciences for health|foundation|initiative|m[ée]decins|msf|ngo|non-?profit|"
                 r"charity|relief|save the children|caritas|ihvn|apin|unicef|world health organi[sz]ation)\b")


def page_path(category: str, page: int) -> str:
    return f"/api/v1/browse/page_info?path=/nigeria/job/{category}&filters[country_id]={COUNTRY_ID}&page={page}"


def page_info_from_html(html: str) -> dict:
    """The first page is embedded in the category page HTML ("page_info": {...}); used by the tests."""
    i = html.find('"page_info":')
    if i < 0:
        raise ValueError("no page_info in page")
    obj, _ = json.JSONDecoder().raw_decode(html[i + len('"page_info":'):])
    return obj


def collect(session, category: str = CATEGORY) -> tuple[list[dict], bool]:
    """All open jobs of a category: (jobs, complete). complete=False when MAX_PAGES stopped the walk."""
    from common.brave_cdp import human_pause

    session.open(f"{SITE}/nigeria/job/{category}")
    jobs: list[dict] = []
    seen: set = set()
    for page in range(1, MAX_PAGES + 1):
        human_pause()
        data = session.get_json(page_path(category, page))
        info = data.get("page_info", data)
        batch = info.get("jobs") or []
        for job in batch:
            if job.get("id") not in seen and not job.get("expired"):
                seen.add(job.get("id"))
                jobs.append(job)
        active = int(info.get("active_count") or 0)
        if not batch or all(j.get("expired") for j in batch) or page >= math.ceil(active / 10) + 1:
            # complete only if every open job Fuzu counts was seen (some may sit after the first closed ones)
            return jobs, len(jobs) >= active
    return jobs, False


def _when(epoch) -> datetime | None:
    try:
        return datetime.fromtimestamp(int(epoch), timezone.utc) if epoch else None
    except (TypeError, ValueError, OverflowError):
        return None


def advert_text(job: dict) -> str:
    return strip_contacts(html_to_text(job.get("description") or "")).strip()


def is_health_job(job: dict) -> bool:
    """Health employers: every post in the category. Others (a college's "Medical Officer"): clinical titles only."""
    industry = job.get("industry") or (job.get("industry_record") or {}).get("name") or ""
    return industry in HEALTH_INDUSTRIES or guess_profession(job.get("title") or "") in CLINICAL


def accept(job: dict, now: datetime | None = None) -> bool:
    now = now or datetime.now(timezone.utc)
    if job.get("expired") or job.get("hide_employer_name") or not (job.get("id") and job.get("path")):
        return False
    company = (job.get("company_name") or "").strip()
    if not company or DIRECT_EMPLOYERS.search(company):
        return False
    end = _when(job.get("campaign_end_date"))
    if end and end + timedelta(days=1) < now:
        return False
    return len(advert_text(job)) >= MIN_TEXT and is_health_job(job)


def drop_templated(jobs: list[dict], limit: int = TEMPLATED_MIN) -> list[dict]:
    """Drop the posts whose advert text is shared, word for word, by `limit` or more posts of the same employer."""
    groups: dict[tuple[str, str], int] = {}
    for job in jobs:
        key = ((job.get("company_name") or "").strip().lower(), advert_text(job))
        groups[key] = groups.get(key, 0) + 1
    return [j for j in jobs if groups[((j.get("company_name") or "").strip().lower(), advert_text(j))] < limit]


def salary_of(job: dict) -> str | None:
    lo, hi = job.get("salary_min") or 0, job.get("salary_max") or 0
    cur = job.get("salary_min_currency") or "NGN"
    per = (job.get("salary_type") or "").strip().lower()
    if lo and hi and hi != lo:
        return f"{cur} {lo:,}-{hi:,}" + (f" {per}" if per else "")
    if lo or hi:
        return f"{cur} {max(lo, hi):,}" + (f" {per}" if per else "")
    info = (job.get("salary_info") or "").strip()
    return info or None


def sector_of(job: dict) -> str:
    company = job.get("company_name") or ""
    industry = (job.get("industry") or "").lower()
    if "non-profit" in industry or NGO.search(company):
        return "ngo"
    if GOVERNMENT.search(company):
        return "public"
    return "private"


def to_payload(job: dict) -> JobPayload:
    title = re.sub(r"\s+", " ", job["title"]).strip()
    company = job["company_name"].strip()
    geo = [g.get("name") for g in job.get("geonames") or [] if g.get("name")]
    city = geo[0] if len(geo) == 1 else None
    state = guess_district(city, job.get("location") if len(geo) <= 1 else None)
    req = job.get("requirements") or {}
    extra = []
    for label, value in (("Education", req.get("education")), ("Experience", req.get("work_experience")),
                         ("Languages", ", ".join(req.get("languages") or [])), ("Job type", job.get("job_type")),
                         ("Workplace", (job.get("workplace_type") or "").replace("onsite", "on site"))):
        if value and not re.fullmatch(r"0\s*\w*", str(value)):  # "0 months": nothing to say
            extra.append(f"{label}: {value}")
    body = clip(advert_text(job), 9000)
    if extra:
        body += "\n\n" + "\n".join(extra)
    start = _when(job.get("campaign_start_date"))
    end = _when(job.get("campaign_end_date"))
    if end and start and not (start + timedelta(days=MIN_DEADLINE_DAYS) <= end <= start + timedelta(days=MAX_CAMPAIGN_DAYS)):
        end = None
    return JobPayload(
        title=title,
        company=company,
        location_district=state,
        location_concelho=city,
        profession=guess_profession(title),
        specialty=None,
        sector=sector_of(job),
        contract_type=guess_contract(f"{job.get('job_type') or ''} {job.get('permanent_position') or ''}"),
        description=body,
        requirements=None,
        salary=salary_of(job),
        application_url=SITE + job["path"],
        source=SOURCE,
        source_id=f"fuzu-{job['id']}",
        published_at=start.isoformat() if start else None,
        expires_at=end.date().isoformat() if end else None,
    )


class FuzuScraper(BaseScraper):
    slug = SOURCE
    name = "Fuzu (medical, health)"

    def fetch(self) -> list[JobPayload]:
        source_file = os.environ.get("FUZU_FROM")
        if source_file:
            jobs, complete = json.loads(Path(source_file).read_text(encoding="utf-8")), False
        else:
            from common.brave_cdp import BraveSession

            with BraveSession() as session:
                jobs, complete = collect(session, CATEGORY)
        if os.environ.get("FUZU_SAVE"):
            Path(os.environ["FUZU_SAVE"]).write_text(json.dumps(jobs, ensure_ascii=False), encoding="utf-8")
        # A full walk is the whole list of open jobs: the ones not in it closed on Fuzu.
        self.last_listings_complete = complete
        now = datetime.now(timezone.utc)
        return [to_payload(job) for job in drop_templated([job for job in jobs if accept(job, now)])]
