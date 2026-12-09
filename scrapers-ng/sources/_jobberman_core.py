"""Jobberman (largest Nigerian job board): listing + detail parsing, cache and crawl shared by medjobs.ng and
schooljobs.ng. Identical file in both repos (vagasaude/wt-ng and vagaeducacao/wt-ng scrapers-ng/sources/); the
site-specific part (categories, job filter, payload) lives in sources/jobberman.py of each repo.

Permission: Jobberman's terms (cl. 21-22) require written authorisation for automated collection; Jobberman gave it
to the owner on 09/12/2026. We still follow robots.txt (checked 09/12/2026): category pages are allowed up to
`?page=10` (`Disallow: /*page=*` with `Allow: *page=2$` ... `*page=10$`), job pages /listings/<slug> are allowed,
/api/, /job/, search (`q=`), filters (`industry=`, `sort=`...) are not. The server reaches the site with our honest
User-Agent, so this runs in the normal server cron (no browser).

Per run: the category pages (newest first, 16 jobs each, at most MAX_PAGES), then the job page of each listing not yet
in the cache (at most MAX_NEW_DETAILS per run, so the first run is spread over a few runs), then a re-check of up to
MAX_RECHECK cached jobs that no longer appear in the pages read (dropped on 404/410 or when the page no longer holds a
JobPosting). Cached jobs stay until their validThrough (or MAX_AGE_DAYS after posting).
"""
from __future__ import annotations

import json
import re
from datetime import datetime, timedelta, timezone
from html import unescape
from pathlib import Path
from typing import Callable

from bs4 import BeautifulSoup

SITE = "https://www.jobberman.com"
MAX_PAGES = 10           # robots.txt allows ?page=2 ... ?page=10
MAX_NEW_DETAILS = 120    # job pages fetched per run for listings not yet cached
MAX_RECHECK = 15         # cached jobs not seen in the pages read, re-checked per run
MAX_AGE_DAYS = 90        # without a validThrough
MAX_VALID_DAYS = 120     # validThrough further than this after posting is not trusted
LISTING_URL = re.compile(r"^https://www\.jobberman\.com/listings/([a-z0-9-]+)/?$")

# get(url) -> (status_code, final_url, text). The caller enforces robots.txt and the delay between requests.
Getter = Callable[[str], "tuple[int, str, str]"]


def category_url(category: str, page: int) -> str:
    return f"{SITE}/jobs/{category}" + (f"?page={page}" if page > 1 else "")


def parse_listing(html: str) -> list[dict]:
    """Job cards of a category page: [{"url", "slug", "title"}] in page order, without duplicates."""
    soup = BeautifulSoup(html, "lxml")
    out: list[dict] = []
    seen: set[str] = set()
    for a in soup.select('a[href*="/listings/"]'):
        href = (a.get("href") or "").split("?")[0].split("#")[0]
        if href.startswith("/"):
            href = SITE + href
        m = LISTING_URL.match(href)
        if not m or href in seen:
            continue
        seen.add(href)
        title = re.sub(r"\s+", " ", a.get_text(" ", strip=True))
        out.append({"url": href, "slug": m.group(1), "title": title})
    return out


def _graph(soup: BeautifulSoup) -> list[dict]:
    items: list[dict] = []
    for script in soup.find_all("script", type="application/ld+json"):
        try:
            data = json.loads(script.string or "")
        except ValueError:
            continue
        if isinstance(data, dict):
            items.extend(data.get("@graph") or [data])
        elif isinstance(data, list):
            items.extend(x for x in data if isinstance(x, dict))
    return items


def first_text(value) -> str:
    if isinstance(value, list):
        value = next((v for v in value if isinstance(v, str) and v), "")
    return value if isinstance(value, str) else ""


def _ref(node) -> str | None:
    return node.get("@id") if isinstance(node, dict) else None


def parse_detail(html: str, url: str) -> dict | None:
    """The job page as a plain dict, or None when it holds no JobPosting (closed or removed)."""
    soup = BeautifulSoup(html, "lxml")
    graph = _graph(soup)
    by_id = {x.get("@id"): x for x in graph if x.get("@id")}
    job = next((x for x in graph if x.get("@type") == "JobPosting"), None)
    if not job:
        return None
    m = re.search(r"listing-(\d+)", job.get("@id") or "")
    org = by_id.get(_ref(job.get("hiringOrganization"))) or job.get("hiringOrganization") or {}
    location = job.get("jobLocation") or {}
    place = by_id.get(_ref(location)) or location
    address = place.get("address") or location.get("address") or {}
    address = by_id.get(_ref(address)) or address
    base_salary = job.get("baseSalary") if isinstance(job.get("baseSalary"), dict) else {}
    salary = base_salary.get("value") if isinstance(base_salary.get("value"), dict) else {}
    experience = job.get("experienceRequirements") if isinstance(job.get("experienceRequirements"), dict) else {}
    education = _ref(job.get("educationRequirements")) or ""
    summary = ""
    head = soup.find(lambda t: t.name in ("h2", "h3", "h4") and t.get_text(strip=True) == "Job summary")
    if head:
        nxt = head.find_next_sibling()
        summary = re.sub(r"\s+", " ", nxt.get_text(" ", strip=True)) if nxt else ""
    slug = LISTING_URL.match(url)
    return {
        "id": m.group(1) if m else (slug.group(1) if slug else url),
        "url": url,
        "title": unescape(re.sub(r"\s+", " ", job.get("title") or "")).strip(),
        "company": unescape((org.get("name") or "").strip()),
        "summary": summary,
        "description": job.get("description") or "",
        "date_posted": job.get("datePosted") or "",
        "valid_through": job.get("validThrough") or "",
        "industry": job.get("industry") or "",
        "category": job.get("occupationalCategory") or "",
        # a string, or a list such as ["INTERN", "VOLUNTEER"]: keep the first
        "employment_type": first_text(job.get("employmentType")),
        "salary_min": salary.get("minValue"),
        "salary_max": salary.get("maxValue"),
        "salary_currency": base_salary.get("currency"),
        "salary_unit": salary.get("unitText"),
        "months_experience": experience.get("monthsOfExperience"),
        "education": education.rsplit("/", 1)[-1] if education else "",
        "level": job.get("qualifications") or "",
        # Jobberman puts the state in streetAddress ("Imo", "Lagos"); addressRegion/Locality are not the place.
        "state": (address.get("streetAddress") or "").strip(),
    }


def parse_when(value: str) -> datetime | None:
    try:
        when = datetime.fromisoformat((value or "").replace("Z", "+00:00"))
    except ValueError:
        return None
    return when if when.tzinfo else when.replace(tzinfo=timezone.utc)


def expiry_of(raw: dict) -> datetime | None:
    posted, valid = parse_when(raw.get("date_posted", "")), parse_when(raw.get("valid_through", ""))
    if valid and posted and posted - timedelta(days=1) <= valid <= posted + timedelta(days=MAX_VALID_DAYS):
        return valid
    return None


def still_open(raw: dict, now: datetime) -> bool:
    end = expiry_of(raw)
    if end:
        return end + timedelta(days=1) > now
    posted = parse_when(raw.get("date_posted", "")) or now
    return posted + timedelta(days=MAX_AGE_DAYS) > now


def load_cache(path: str | None) -> dict | None:
    if not path or not Path(path).exists():
        return {}
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else None
    except (OSError, ValueError):
        return None


def save_cache(path: str | None, cache: dict) -> None:
    if not path:
        return
    tmp = Path(path + ".tmp")
    tmp.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
    tmp.replace(path)


def crawl(get: Getter, categories: list[str], cache: dict, now: datetime,
          want_card: Callable[[dict], bool] = lambda card: True) -> tuple[dict, dict]:
    """Update the cache from the category pages; return (cache, stats). One bad page never stops the run."""
    stamp = now.isoformat()
    listed: dict[str, dict] = {}
    stats = {"pages": 0, "cards": 0, "new": 0, "rechecked": 0, "dropped": 0, "errors": 0}
    for category in categories:
        for page in range(1, MAX_PAGES + 1):
            status, _, html = get(category_url(category, page))
            stats["pages"] += 1
            if status != 200:
                stats["errors"] += status != 404
                break
            cards = [c for c in parse_listing(html) if c["url"] not in listed]
            if not cards:
                break
            for card in cards:
                listed[card["url"]] = card
    stats["cards"] = len(listed)
    by_url = {v["raw"]["url"]: k for k, v in cache.items()}
    for url, card in listed.items():
        key = by_url.get(url)
        if key:
            cache[key]["last_listed"] = stamp
            continue
        if stats["new"] >= MAX_NEW_DETAILS or not want_card(card):
            continue
        status, final, html = get(url)
        stats["new"] += 1
        if status != 200 or not LISTING_URL.match(final.split("?")[0]):
            stats["errors"] += status not in (404, 410)
            continue
        raw = parse_detail(html, url)
        if raw:
            cache[raw["id"]] = {"raw": raw, "first_seen": stamp, "last_checked": stamp, "last_listed": stamp}
    # cached jobs that fell off the pages read: re-check the least recently checked ones
    stale = sorted((k for k, v in cache.items() if v.get("last_listed") != stamp),
                   key=lambda k: cache[k].get("last_checked", ""))
    for key in stale[:MAX_RECHECK]:
        status, final, html = get(cache[key]["raw"]["url"])
        stats["rechecked"] += 1
        if status in (404, 410) or (status == 200 and not LISTING_URL.match(final.split("?")[0])):
            cache.pop(key)
            stats["dropped"] += 1
            continue
        if status == 200:
            raw = parse_detail(html, cache[key]["raw"]["url"])
            if raw is None:
                cache.pop(key)
                stats["dropped"] += 1
                continue
            cache[key]["raw"] = raw
            cache[key]["last_checked"] = stamp
    cache = {k: v for k, v in cache.items() if still_open(v["raw"], now)}
    return cache, stats
