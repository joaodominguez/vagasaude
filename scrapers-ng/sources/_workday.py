"""Shared Workday (wday/cxs JSON) helpers for the NGO sources IRC and FHI 360.

STATUS 08/12/2026: with the honest bot User-Agent, theirc.wd1.myworkdayjobs.com and fhi.wd1.myworkdayjobs.com answer
the JSON API, the job pages and (for IRC) the sitemap with a Cloudflare managed challenge ("Security Check, enable
JavaScript and cookies", HTTP 429). Challenges are NOT bypassed: `WorkdayBlocked` is raised and the source is
disabled (see sources/__init__.py, DISABLED_SCRAPERS). The parsing code below follows Workday's documented JSON
shape and is unit-tested against synthetic fixtures (tests/fixtures/workday_*_synthetic.json), because no real JSON
response could be obtained. Re-enable only with the host's permission or if the challenge disappears.
"""
from __future__ import annotations

import re

from common.models import JobPayload
from common.normalize import guess_contract, guess_district, guess_profession, html_to_text
from common.robots import RobotsGuard
from common.sanitize import clip, strip_contacts

HEALTH_RE = re.compile(
    r"(?i)health|nutrition|pharmac|nurs|midwi|clinic|medical|srh|sexual and reproductive|wash\b|epidemi|hiv|malaria|"
    r"immuni|vaccin|psychosocial|mental|laborator|infection|disease|surveillance|maternal|child|referral")


class WorkdayBlocked(RuntimeError):
    pass


def check_response(response) -> None:
    body = response.text[:2000] if response.status_code in (403, 429) or "html" in response.headers.get("content-type", "") else ""
    if response.status_code in (403, 429) or "Security Check" in body or "_cf_chl_opt" in body:
        raise WorkdayBlocked(f"Cloudflare challenge / rate limit (HTTP {response.status_code}); not bypassed")
    response.raise_for_status()


def is_health(title: str, text: str) -> bool:
    if HEALTH_RE.search(title):
        return True
    return len(re.findall(r"(?i)\bhealth", text[:6000])) >= 3


def is_nigeria(info: dict) -> bool:
    places = [info.get("location") or "", *(info.get("additionalLocations") or [])]
    country = ((info.get("country") or {}).get("descriptor")) or ""
    return country.lower() == "nigeria" or any(re.search(r"(?i)nigeria", p) for p in places)


def build_job(info: dict, *, source: str, company: str, apply_url: str, source_id: str, require_health: bool = True) -> JobPayload | None:
    title = str(info.get("title") or "").strip()
    if not title or not is_nigeria(info):
        return None
    description = strip_contacts(html_to_text(str(info.get("jobDescription") or "")))
    if require_health and not is_health(title, description):
        return None
    location = info.get("location") or ""
    pieces = [p.strip() for p in location.split(",") if p.strip()]
    city = pieces[0] if pieces and pieces[0].lower() != "nigeria" else None
    start = str(info.get("startDate") or "")[:10] or None
    return JobPayload(
        title=title,
        company=company,
        location_district=guess_district(city, location),
        location_concelho=city,
        profession=guess_profession(title, fallback=description[:300]),
        specialty=None,
        sector="ngo",
        contract_type=guess_contract(str(info.get("timeType") or "") + " " + title),
        description=clip(description, 8000),
        requirements=None,
        salary=None,
        application_url=apply_url,
        source=source,
        source_id=source_id,
        published_at=start,
        expires_at=None,
    )


def fetch_workday(client, *, host: str, tenant: str, site: str, source: str, company: str, search: str = "Nigeria",
                  max_pages: int = 6) -> tuple[list[JobPayload], bool]:
    """POST list (limit 20 / offset) + GET detail JSON per posting. Returns (jobs, complete)."""
    guard = RobotsGuard(client)
    base = f"https://{host}"
    list_url = f"{base}/wday/cxs/{tenant}/{site}/jobs"
    if not guard.allowed(list_url):
        print(f"[robots] disallowed, skipped: {list_url}")
        return [], False
    postings: list[dict] = []
    total = None
    offset = 0
    for _ in range(max_pages):
        client._throttle()
        response = client.client.post(
            list_url,
            json={"appliedFacets": {}, "limit": 20, "offset": offset, "searchText": search},
            headers={"Content-Type": "application/json", "Accept": "application/json"},
        )
        check_response(response)
        data = response.json()
        total = data.get("total", total)
        batch = data.get("jobPostings") or []
        postings.extend(batch)
        offset += 20
        if not batch or (total is not None and offset >= total):
            break
    jobs: list[JobPayload] = []
    complete = total is not None and len(postings) >= total
    for posting in postings:
        path = posting.get("externalPath")
        if not path:
            continue
        loc = posting.get("locationsText") or ""
        if "nigeria" not in (loc + path).lower() and not re.search(r"(?i)\d+ locations", loc):
            continue
        detail_url = f"{base}/wday/cxs/{tenant}/{site}{path}"
        if not guard.allowed(detail_url):
            complete = False
            continue
        client._throttle()
        response = client.client.get(detail_url, headers={"Accept": "application/json"})
        check_response(response)
        info = (response.json() or {}).get("jobPostingInfo") or {}
        apply_url = info.get("externalUrl") or f"{base}/{site}{path}"
        req = info.get("jobReqId") or path.rsplit("_", 1)[-1]
        job = build_job(info, source=source, company=company, apply_url=apply_url, source_id=f"{source}-{req}")
        if job:
            jobs.append(job)
    return jobs, complete
