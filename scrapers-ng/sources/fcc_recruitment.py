"""Federal Character Commission (FCC) recruitment adverts: a NOTICES source, not a jobs source.

URL: https://fcc.gov.ng/recruitment/ (WordPress job-listing plugin) -> detail /job-listings/<slug>/.
robots.txt (checked 08/12/2026): `User-agent: *  Disallow: /wp-admin/  Allow: /wp-admin/admin-ajax.php`
(plus sitemaps). The list and the detail pages are allowed.

These are AGGREGATED adverts published by federal bodies (many posts in one advert, often paper or
Google-Form applications), so they are sent to POST /api/recruitment/ingest as notices (kind = "notices"),
never as JobPostings. Only HEALTH-sector adverts are kept (teaching hospitals, federal medical centres,
specialist / neuropsychiatric hospitals, health agencies); universities, colleges and other bodies are skipped.

Closing dates are never invented: an explicit date ("on or before Wednesday, 9th December, 2026") gives
closes_at + "exact"; a relative one ("six weeks from the date of this advertisement") gives closes_at = None,
"relative", the advert's own words in closing_basis and an explicitly-named `closes_at_estimate`.
E-mail addresses and phone numbers are stripped from every text field.
"""
from __future__ import annotations

import json
import re
from datetime import date, datetime, timedelta

from bs4 import BeautifulSoup

from common.http import HttpClient
from common.models import BaseScraper
from common.normalize import guess_district
from common.robots import RobotsGuard, polite_get_text
from common.sanitize import EMAIL_RE, clip, strip_contacts

LIST_URL = "https://fcc.gov.ng/recruitment/"
SOURCE_NAME = "Federal Character Commission"

HEALTH_ORG = re.compile(
    r"(?i)teaching hospital|medical cent(?:re|er)|hospital|neuro-?psychiatric|specialist|orthop(?:a)?edic|dental|"
    r"nursing and midwifery|primary health|health|disease control|medical")
EDU_ORG = re.compile(r"(?i)universit|college|polytechnic|school|institute of")
HEALTH_STRONG = re.compile(r"(?i)teaching hospital|medical cent(?:re|er)|hospital|neuro-?psychiatric|primary health|disease control")

NUM_WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10, "twelve": 12}
MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December"


def is_health_org(org: str) -> bool:
    if HEALTH_STRONG.search(org):
        return True
    return bool(HEALTH_ORG.search(org)) and not EDU_ORG.search(org)


def clean_org(name: str) -> str:
    name = re.sub(r"\s+", " ", name).strip().rstrip(".,")
    if name.isupper():
        name = name.title().replace("’S", "’s").replace("'S", "'s")
        name = re.sub(r"\b(Of|And|For|The)\b", lambda m: m.group(1).lower(), name)
    return name


def parse_list(html: str) -> list[dict]:
    soup = BeautifulSoup(html, "lxml")
    items = []
    for node in soup.select("#job-listings-results .job-listing"):
        link = node.find("a", href=re.compile(r"/job-listings/"))
        if not link:
            continue
        ld: dict = {}
        sc = node.select_one('script[type="application/ld+json"]')
        if sc and sc.string:
            try:
                ld = json.loads(sc.string)
            except ValueError:
                ld = {}
        org = ((ld.get("hiringOrganization") or {}).get("name")) or ld.get("title") or link.get_text(" ", strip=True)
        address = ((ld.get("jobLocation") or {}).get("address")) or ""
        items.append({
            "url": link["href"],
            "organisation": clean_org(str(org)),
            "address": str(address),
            "posted": str(ld.get("datePosted") or "")[:10] or None,
            "ld_description": ld.get("description") or "",
        })
    return items


def _flat(text: str) -> str:
    text = re.sub(r"\s+", " ", text)
    return re.sub(r"(\d)\s+(st|nd|rd|th)\b", r"\1\2", text)


def _to_date(day: str, month: str, year: str) -> str | None:
    try:
        return datetime.strptime(f"{int(day)} {month} {year}", "%d %B %Y").strftime("%Y-%m-%d")
    except ValueError:
        return None


def parse_closing(flat: str, base_date: str | None) -> dict:
    """Return closes_at / precision / basis / estimate from the advert's own wording."""
    exact = re.search(
        rf"closing date[^.]{{0,120}}?(?:on or before|not later than|is|by)\s+(?:\w+day,?\s+)?(\d{{1,2}})(?:st|nd|rd|th)?\s+({MONTHS}),?\s+(\d{{4}})", flat, re.I)
    if exact:
        value = _to_date(exact.group(1), exact.group(2).title(), exact.group(3))
        if value:
            return {"closes_at": value, "closes_at_precision": "exact", "closing_basis": clip(exact.group(0), 200)}
    exact2 = re.search(rf"(?:deadline|close[sd]?|closing date)[^.]{{0,40}}?(\d{{1,2}})(?:st|nd|rd|th)?\s+({MONTHS}),?\s+(\d{{4}})", flat, re.I)
    if exact2:
        value = _to_date(exact2.group(1), exact2.group(2).title(), exact2.group(3))
        if value:
            return {"closes_at": value, "closes_at_precision": "exact", "closing_basis": clip(exact2.group(0), 200)}
    rel = re.search(
        r"(?:closing date|deadline)[^.]{0,120}?\b(\w+)\s*(?:\(\d+\)\s*)?(week|weeks|month|months|days)\b[^.]{0,60}", flat, re.I)
    if not rel:
        rel = re.search(r"\b(\w+)\s*(?:\(\d+\)\s*)?(weeks?|days)\s+(?:from|after)\b[^.]{0,80}", flat, re.I)
    if rel:
        out = {"closes_at": None, "closes_at_precision": "relative", "closing_basis": clip(rel.group(0).strip(), 200)}
        word = rel.group(1).lower()
        count = NUM_WORDS.get(word) or (int(word) if word.isdigit() else None)
        unit = rel.group(2).lower()
        if count and base_date and unit.startswith(("week", "day")):
            days = count * (7 if unit.startswith("week") else 1)
            est = date.fromisoformat(base_date) + timedelta(days=days)
            out["closes_at_estimate"] = est.isoformat()
        return out
    return {"closes_at": None, "closes_at_precision": "unknown", "closing_basis": None}


def parse_roles(lines: list[str]) -> list[str]:
    roles: list[str] = []
    skip = re.compile(r"(?i)^(requirements?|qualifications?|candidates?|applicants?|salary|evidence|ref|date|signed|introduction|method|submission|note)\b")
    for i, line in enumerate(lines):
        inline = re.match(r"^\d{1,3}\.\s+(\S.{2,90})$", line)
        alone = re.match(r"^\d{1,3}\.?$", line)
        name = None
        if inline:
            name = inline.group(1)
        elif alone and i + 1 < len(lines):
            nxt = lines[i + 1]
            if re.search(r"[A-Za-z]{3}", nxt) and not re.match(rf"^(st|nd|rd|th|{MONTHS})\b", nxt):
                name = nxt
        if not name or skip.match(name) or len(name) > 90 or name.endswith(":"):
            continue
        name = re.sub(r"\s+", " ", name).strip()
        if name.lower() not in [r.lower() for r in roles]:
            roles.append(name)
    return roles[:80]


def parse_requirements(lines: list[str]) -> list[str]:
    out: list[str] = []
    for line in lines:
        if re.match(r"(?i)^(evidence of|candidates? must|applicants? must|must possess|a minimum of|minimum of)", line) and len(line) < 300:
            line = strip_contacts(line)
            if line not in out:
                out.append(line)
    return out[:8]


def parse_apply(flat: str, content) -> tuple[str, str | None]:
    links = [a["href"] for a in content.find_all("a", href=True) if a["href"].startswith("http") and "fcc.gov.ng" not in a["href"]]
    if links:
        link = links[0]
        method = "form" if re.search(r"forms\.gle|docs\.google\.com/forms|typeform|jotform", link) else "portal"
        return method, link
    m = re.search(r"(?:visit|log on to|website of)[^.]{0,120}?((?:https?://)?www\.[\w.-]+\.[a-z]{2,}[\w/.-]*)", flat, re.I)
    if m:
        url = m.group(1)
        return "portal", url if url.startswith("http") else "https://" + url
    if re.search(r"(?i)online (?:application|portal)|apply online", flat):
        return "portal", None
    if re.search(r"(?i)sealed envelope|hand[- ]deliver|addressed to the", flat):
        return "paper", None
    if EMAIL_RE.search(flat) or re.search(r"(?i)\bby e-?mail\b|e-?mail (?:your|the|a)\b", flat):
        return "email", None
    return "unknown", None


def parse_notice(html: str, item: dict) -> dict | None:
    soup = BeautifulSoup(html, "lxml")
    content = soup.select_one("article.job_listing") or soup.select_one("article")
    if content is None:
        return None
    for tag in content.select("script, style, form"):
        tag.decompose()
    text = content.get_text("\n", strip=True)
    marker = text.find("Job Description")
    body = text[marker + len("Job Description"):] if marker >= 0 else text
    # cut the site boilerplate that follows the advert
    body = re.split(r"\nData Privacy Consent|\nApply for this Position|\nRelated\n", body)[0]
    lines = [strip_contacts(l.strip()) for l in body.split("\n") if l.strip()]
    flat = _flat(strip_contacts(" ".join(lines)))
    advert_date = None
    m = re.search(rf"(?:Date:\s*)?(\d{{1,2}})(?:st|nd|rd|th)?\s+({MONTHS}),?\s+(\d{{4}})", flat[:600], re.I)
    if m:
        advert_date = _to_date(m.group(1), m.group(2).title(), m.group(3))
    base_date = advert_date or item.get("posted")
    closing = parse_closing(flat, base_date)
    roles = parse_roles(lines)
    method, apply_url = parse_apply(flat, content)
    org = item["organisation"]
    state = guess_district(None, item.get("address")) if item.get("address") else "Nigeria"
    if state == "Nigeria":
        state = guess_district(None, org)
    summary_parts = []
    intro = re.search(r"(Applications? (?:are|is) (?:hereby )?invited[^.:]{0,300}[.:])", flat)
    if intro:
        summary_parts.append(intro.group(1).strip())
    if roles:
        summary_parts.append("Posts: " + "; ".join(roles[:25]) + (" ..." if len(roles) > 25 else "") + ".")
    if closing.get("closing_basis"):
        summary_parts.append("Closing: " + closing["closing_basis"].rstrip(".") + ".")
    positions = None
    if roles:
        positions = f"{len(roles)} posts advertised, including " + ", ".join(roles[:4]) + ("..." if len(roles) > 4 else "")
    slug = item["url"].rstrip("/").rsplit("/", 1)[-1]
    notice = {
        "source_id": f"fcc-{slug[:100]}",
        "title": f"Recruitment at {org}",
        "organisation": org,
        "state": state if state != "Nigeria" else None,
        "sector": "health",
        "advert_date": advert_date or item.get("posted"),
        "closes_at": closing["closes_at"],
        "closes_at_precision": closing["closes_at_precision"],
        "closing_basis": closing["closing_basis"],
        "positions_summary": positions,
        "roles": roles,
        "requirements": parse_requirements(lines),
        "apply_method": method,
        "official_url": item["url"],
        "apply_url": apply_url,
        "summary": clip(" ".join(summary_parts) or flat, 1500),
        "source_name": SOURCE_NAME,
        "source_url": LIST_URL,
    }
    if "closes_at_estimate" in closing:
        notice["closes_at_estimate"] = closing["closes_at_estimate"]
        notice["closes_at_estimate_basis"] = (
            "advert date" if advert_date else "FCC posting date") + " + the period stated in the advert (estimate only)"
    return notice


class FccRecruitmentScraper(BaseScraper):
    slug = "fcc-recruitment"
    name = "Federal Character Commission (recruitment notices)"
    kind = "notices"

    def fetch(self):  # pragma: no cover - notices source
        raise NotImplementedError("fcc-recruitment is a notices source: use fetch_notices()")

    def fetch_notices(self) -> list[dict]:
        client = HttpClient()
        guard = RobotsGuard(client)
        notices: list[dict] = []
        try:
            html = polite_get_text(client, guard, LIST_URL)
            if not html:
                return []
            for item in parse_list(html):
                if not is_health_org(item["organisation"]):
                    continue
                page = polite_get_text(client, guard, item["url"])
                notice = parse_notice(page, item) if page else None
                if notice:
                    notices.append(notice)
        finally:
            client.close()
        return notices
