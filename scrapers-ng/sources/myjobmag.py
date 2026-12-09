"""MyJobMag (Nigerian general job board): public aggregator feed, health jobs only.

URL: https://www.myjobmag.com/aggregate_feed.xml. MyJobMag lists it on its public /feeds/ page ("Aggregate Feed") for
job aggregators. robots.txt (checked 09/12/2026): `Disallow: /search/jobs?*`, `/*?`, `/apply-now/`, `/job-application/`,
login/profile paths; /aggregate_feed.xml is allowed. The terms (/terms) have no clause against reuse.
One request per run. The feed holds only the latest ~100 posts (~3 hours of a working day), so:
  * the run must be frequent (hourly cron, see run-scrapers.sh) and
  * a cache (env MYJOBMAG_CACHE, JSON file) keeps every accepted post until its closing date (`expiryDate`) or, without one,
    MAX_AGE_DAYS after publication; the whole cache is sent on every run, so a post that leaves the cache expires on the site.
Only full adverts are kept (decision of the owner 09/12/2026: "só anúncios completos, não quero resumos"): the job text
(introduction + description) must have at least MIN_TEXT characters, and the full text is published (no excerpt).
Contacts (contact_email/contact_telephone, e-mails and phones in the text) are never published. The apply URL is the
MyJobMag posting given in the feed (a_fields.php?id=...).
"""
from __future__ import annotations

import json
import os
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from common.normalize import guess_contract, guess_district, guess_profession, html_to_text, norm
from common.robots import RobotsGuard, polite_get_text
from common.sanitize import clip, strip_contacts

FEED_URL = "https://www.myjobmag.com/aggregate_feed.xml"
SOURCE = "myjobmag"
MAX_AGE_DAYS = 30          # posts without a closing date stay this long after publication
MAX_DEADLINE_DAYS = 90     # closing dates further away are not trusted (cap)
MIN_TEXT = 400             # characters of job text (introduction + description) for a "full advert"
MIN_DESCRIPTION = 150      # the description itself (not just the company blurb) must say something
LAGOS = timezone(timedelta(hours=1))
FIELDS = ("id", "link", "title", "position", "introduction", "company", "experience", "description", "studies",
          "industry", "contract", "working_hours", "salary", "city_area", "location", "region", "pubDate", "expiryDate")

HEALTH_INDUSTRIES = {"Healthcare / Medical"}
CLINICAL = {
    "Doctors", "Nursing & Midwifery", "Pharmacy", "Medical Laboratory", "Radiography & Imaging",
    "Physiotherapy & Rehabilitation", "Community Health", "Dentistry", "Optometry", "Nutrition",
    "Mental Health & Psychology",
}
HEALTH_WORDS = re.compile(
    r"(?i)\b(health|medical|clinic\w*|hospital|nurs\w*|midwi\w*|hiv|malaria|tuberculosis|immuni[sz]\w*|vaccin\w*|"
    r"nutrition|epidemiolog\w*|maternal|reproductive|pharmac\w*)\b")
EDUCATION_INDUSTRIES = {"Education / Teaching"}
# Employers whose own careers pages are already sources of medjobs.ng (full advert + direct application): skip
# their MyJobMag copies (the company name differs, e.g. "Jhpiego - John Hopkins University", so the hash dedupe misses them).
DIRECT_EMPLOYERS = re.compile(r"(?i)\b(jhpiego|cedarcrest|kelina|garki hospital|lily hospitals?|national orthopaedic hospital,? igbobi|nohil)\b")
GOVERNMENT = re.compile(r"(?i)\b(federal|state government|ministry|commission|teaching hospital|federal medical centre|"
                        r"general hospital|state university|polytechnic|college of education)\b")


def _date(value: str) -> datetime | None:
    if not value:
        return None
    try:
        when = parsedate_to_datetime(value)
    except (TypeError, ValueError):
        return None
    return when if when.tzinfo else when.replace(tzinfo=LAGOS)


# cp1252 characters that stand for bytes 0x80-0x9f when UTF-8 text was decoded as Windows-1252.
_CP1252 = {ch: bytes([b]) for b in range(0x80, 0xA0) for ch in [bytes([b]).decode("cp1252", errors="ignore")] if ch}
_RUN = re.compile("(?:[\u00c2-\u00f4][\u0080-\u00bf" + "".join(_CP1252) + "]+)+")


def _bytes_of(run: str) -> bytes | None:
    out = bytearray()
    for ch in run:
        if ord(ch) < 256:
            out.append(ord(ch))
        elif ch in _CP1252:
            out += _CP1252[ch]
        else:
            return None
    return bytes(out)


def _fix_run(match: "re.Match[str]") -> str:
    run = match.group(0)
    for _ in range(5):
        raw = _bytes_of(run)
        if raw is None:
            break
        try:
            fixed = raw.decode("utf-8")
        except UnicodeDecodeError:
            break
        if fixed == run:
            break
        run = fixed
    return run


def fix_mojibake(text: str) -> str:
    """The feed is UTF-8 but some posts were encoded two to four times ('Ã\x83Â¢...' for '₦', 'â€™' for '’'):
    undo it run by run, so a field that also has correct non-Latin characters is still repaired."""
    for _ in range(5):
        fixed = _RUN.sub(_fix_run, text)
        if fixed == text:
            break
        text = fixed
    return text.replace("\u00a0", " ")


def parse_feed(xml: str | bytes) -> list[dict]:
    """Feed items as plain dicts (no filtering; contact fields are not read). The XML declares iso-8859-1 but the
    bytes are UTF-8, so bytes are decoded as UTF-8 here before parsing."""
    if isinstance(xml, bytes):
        xml = xml.decode("utf-8", errors="replace")
    xml = re.sub(r"^\s*<\?xml[^>]*\?>", "", xml)
    root = ET.fromstring(xml)
    return [{tag: fix_mojibake((item.findtext(tag) or "").strip()) for tag in FIELDS} for item in root.iter("item")]


def job_text(raw: dict) -> tuple[str, str]:
    """(full text to publish, description only), contacts removed."""
    intro = strip_contacts(html_to_text(raw.get("introduction"))).strip()
    desc = strip_contacts(html_to_text(raw.get("description"))).strip()
    text = desc if not intro or intro in desc else f"{intro}\n\n{desc}"
    return text.strip(), desc


def is_full_advert(raw: dict) -> bool:
    text, desc = job_text(raw)
    return len(text) >= MIN_TEXT and len(desc) >= MIN_DESCRIPTION


def is_health_job(raw: dict) -> bool:
    title = raw.get("position") or raw.get("title") or ""
    profession = guess_profession(title)
    if profession == "Other":
        return False
    industry = raw.get("industry") or ""
    if industry in EDUCATION_INDUSTRIES:
        # schools hire nurses (health); counsellors and lab posts at schools/universities belong to schooljobs.ng
        return profession in {"Doctors", "Nursing & Midwifery", "Pharmacy"}
    if industry in HEALTH_INDUSTRIES:
        return True
    if profession in CLINICAL:
        return True
    if profession == "Public Health & Programmes":
        return bool(HEALTH_WORDS.search(title)
                    or (industry.startswith("NGO") and HEALTH_WORDS.search(raw.get("description") or "")))
    return False


def sector_of(raw: dict) -> str:
    industry = raw.get("industry") or ""
    if industry.startswith("NGO"):
        return "ngo"
    if industry == "Government" or GOVERNMENT.search(raw.get("company") or ""):
        return "public"
    return "private"


def trusted_deadline(raw: dict) -> datetime | None:
    """The closing date stated by the post, when plausible (not before publication, not absurdly far)."""
    published = _date(raw.get("pubDate", ""))
    deadline = _date(raw.get("expiryDate", ""))
    if not (deadline and published):
        return None
    if published - timedelta(days=1) <= deadline <= published + timedelta(days=MAX_DEADLINE_DAYS):
        return deadline
    return None


def expiry_of(raw: dict, now: datetime) -> datetime:
    deadline = trusted_deadline(raw)
    if deadline:
        return deadline + timedelta(hours=23, minutes=59)
    return (_date(raw.get("pubDate", "")) or now) + timedelta(days=MAX_AGE_DAYS)


def to_payload(raw: dict) -> JobPayload:
    title = (raw.get("position") or re.sub(r"\s+at\s+.+$", "", raw.get("title") or "")).strip()
    text, _ = job_text(raw)
    region = raw.get("region") or raw.get("location") or ""
    state = guess_district(raw.get("city_area") or None, region)
    # `location`/`region` hold the state ("Lagos", "Ogun", "All" = nationwide); only city_area (rare) or Abuja is a town.
    location = raw.get("city_area") or ("Abuja" if norm(region) == "abuja" else None)
    published = _date(raw.get("pubDate", ""))
    deadline = trusted_deadline(raw)
    extra = []
    for label, key in (("Experience", "experience"), ("Qualification", "studies"), ("Contract", "contract"),
                       ("Working hours", "working_hours")):
        value = re.sub(r"\s+", " ", raw.get(key) or "").strip(" -")
        value = re.sub(r"^(\d+)\s*-\s*years$", r"\1+ years", value)  # "8 -  years" -> "8+ years"
        if value and value != "0" and not (key == "experience" and not re.search(r"\d", value)):
            extra.append(f"{label}: {value}")
    body = clip(text, 9000)
    if extra:
        body += "\n\n" + "\n".join(extra)
    return JobPayload(
        title=title,
        company=raw["company"].strip(),
        location_district=state,
        location_concelho=location,
        profession=guess_profession(title),
        specialty=None,
        sector=sector_of(raw),
        contract_type=guess_contract(f"{raw.get('contract', '')} {raw.get('working_hours', '')}"),
        description=body,
        requirements=None,
        salary=(raw.get("salary") or "").strip() or None,
        application_url=raw["link"],
        source=SOURCE,
        source_id=f"myjobmag-{raw['id']}",
        published_at=published.astimezone(timezone.utc).isoformat() if published else None,
        expires_at=deadline.date().isoformat() if deadline else None,
    )


def accept(raw: dict) -> bool:
    if not (raw.get("id") and raw.get("link") and raw.get("company")):
        return False
    if DIRECT_EMPLOYERS.search(raw["company"]):
        return False
    return is_full_advert(raw) and is_health_job(raw)


def _load_cache(path: str | None) -> dict | None:
    if not path or not Path(path).exists():
        return {}
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else None
    except (OSError, ValueError):
        return None


def _save_cache(path: str | None, cache: dict) -> None:
    if not path:
        return
    tmp = Path(path + ".tmp")
    tmp.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
    tmp.replace(path)


def merge(cache: dict, feed: list[dict], now: datetime) -> dict:
    """Add the accepted feed items to the cache and drop the ones past their expiry."""
    # posts cached before a fix_mojibake improvement are repaired too
    cache = {k: {f: fix_mojibake(v) if isinstance(v, str) else v for f, v in raw.items()} for k, raw in cache.items()}
    for raw in feed:
        if accept(raw):
            cache[raw["id"]] = raw
    return {k: v for k, v in cache.items() if expiry_of(v, now) > now and accept(v)}


class MyJobMagScraper(BaseScraper):
    slug = SOURCE
    name = "MyJobMag (health)"

    def fetch(self) -> list[JobPayload]:
        cache_path = os.environ.get("MYJOBMAG_CACHE")
        cache = _load_cache(cache_path)
        # Without a cache file the batch is just the current feed: never expire the others on that basis.
        self.last_listings_complete = cache is not None and bool(cache_path)
        cache = cache or {}
        client = HttpClient()
        try:
            text = polite_get_text(client, RobotsGuard(client), FEED_URL)
        finally:
            client.close()
        if not text:
            self.last_listings_complete = False
            return []
        cache = merge(cache, parse_feed(text), datetime.now(timezone.utc))
        _save_cache(cache_path, cache)
        return [to_payload(raw) for raw in cache.values()]
