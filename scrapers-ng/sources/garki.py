"""Garki Hospital, Abuja (private): WordPress "Vacancies" category.

URL: https://garkihospital.com/category/vacancies/ (list) -> one detail page per post.
robots.txt (checked 08/12/2026): `User-agent: *  Disallow: /wp-admin/  Allow: /wp-admin/admin-ajax.php`.
The list and the post pages are allowed.
Applications are made by e-mail: the application_url is always the post URL, never an e-mail. E-mail
addresses and phone numbers are stripped from the descriptions. One job per role when the post lists
roles explicitly (numbered "1. ROLE" lines or "Role - CODE 001"); otherwise one job per post.
`published_at` = post date; `expires_at` only when the post states an "Application Deadline";
posts whose stated deadline is already past are skipped.
"""
from __future__ import annotations

import re
from datetime import date, datetime

from bs4 import BeautifulSoup

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from common.normalize import guess_profession, slugify
from common.robots import RobotsGuard, polite_get_text
from common.sanitize import clip, strip_contacts

LIST_URL = "https://garkihospital.com/category/vacancies/"
COMPANY = "Garki Hospital"
MAX_POSTS = 20

ROLE_NUMBERED = re.compile(r"^\d+\.\s+(\S.{2,80})$")
ROLE_CODED = re.compile(r"^(.{3,80}?)\s+[–—-]\s+[A-Z]{2,6}\s?\d{3}$")
TAIL_START = re.compile(r"(?i)^(general requirements|salary|method of application|interested|please note|candidates for all|only )")
DROP_LINE = re.compile(r"(?i)^please note:?$|only emailed|forward (these|their)|email|e-mail|subject line|curriculum vitae|application letter|daytime telephone|copies of credentials|position title as the subject|careers@")
ORDINAL_DATE = re.compile(r"(\d{1,2})(?:st|nd|rd|th)?\s+([A-Z][a-z]+)\s+(\d{4})")


def parse_list(html: str) -> list[dict]:
    soup = BeautifulSoup(html, "lxml")
    posts = []
    for art in soup.select("article"):
        link = art.select_one("a.entry-title") or art.find("a", href=True)
        if not link:
            continue
        date_el = art.select_one(".published")
        posts.append({
            "url": link["href"],
            "title": link.get_text(" ", strip=True),
            "date": _parse_date(date_el.get_text(strip=True)) if date_el else None,
        })
    return posts


def _parse_date(text: str) -> str | None:
    text = text.strip()
    for fmt in ("%B %d, %Y", "%d %B %Y"):
        try:
            return datetime.strptime(text, fmt).strftime("%Y-%m-%d")
        except ValueError:
            pass
    return None


def _title_from_post(title: str) -> str:
    t = re.sub(r"(?i)^(vacanc(?:y|ies)\s+(?:for|in)\s+(?:our\s+)?)", "", title).strip()
    t = t.title().replace("’S", "’s")
    t = re.sub(r"(?<=[a-z])s$", "", t) if re.search(r"(?:ers|ors|ants)$", t) else t
    return t


def parse_post(html: str, url: str, list_title: str = "", list_date: str | None = None) -> list[JobPayload]:
    soup = BeautifulSoup(html, "lxml")
    if not list_title:
        og = soup.find("meta", property="og:title")
        raw = (og.get("content") if og else None) or (soup.title.get_text() if soup.title else "")
        list_title = re.split(r"\s+[|\u2013-]\s+", raw)[0].strip()
    content = soup.select_one("article .entry-content") or soup.select_one("article")
    if content is None:
        return []
    date_el = soup.select_one("article .published")
    published = _parse_date(date_el.get_text(strip=True)) if date_el else list_date
    lines = [strip_contacts(x) for x in content.get_text("\n", strip=True).split("\n") if x.strip()]
    text_all = "\n".join(lines)
    expires = None
    m = re.search(r"Application Deadline:?\s*\n?\s*(\d{1,2})(?:st|nd|rd|th)?\s+([A-Z][a-z]+)\s+(\d{4})", text_all)
    if m:
        expires = _parse_date(f"{m.group(1)} {m.group(2)} {m.group(3)}")
    if expires and expires < date.today().isoformat():
        return []

    intro: list[str] = []
    roles: list[tuple[str, int]] = []
    for i, line in enumerate(lines):
        mm = ROLE_CODED.match(line) or ROLE_NUMBERED.match(line)
        if mm and len(line) < 100:
            roles.append((mm.group(1).strip().rstrip(":"), i))
    tail_start = len(lines)
    last_role_i = roles[-1][1] if roles else -1
    for i in range(last_role_i + 1, len(lines)):
        if TAIL_START.match(lines[i]):
            tail_start = i
            break
    tail = [l for l in lines[tail_start:] if not DROP_LINE.search(l)]
    how = "How to apply: by e-mail, as explained in the original advert on the Garki Hospital website."

    def build(title: str, body: list[str], rid: str) -> JobPayload:
        description = "\n".join(body + tail + [how])
        return JobPayload(
            title=title,
            company=COMPANY,
            location_district="Federal Capital Territory",
            location_concelho="Abuja",
            profession=guess_profession(title),
            specialty=None,
            sector="private",
            contract_type=None,
            description=clip(description, 6000),
            requirements=None,
            salary=None,
            application_url=url,
            source="garki-hospital",
            source_id=rid,
            published_at=published,
            expires_at=expires,
        )

    if len(roles) >= 2:
        first_i = roles[0][1]
        intro = [l for l in lines[1 if re.match(r"^[A-Z][a-z]+ \d{1,2}, \d{4}$", lines[0]) else 0:first_i] if not DROP_LINE.search(l)]
        intro = [l for l in intro if l.lower() != "vacancies" and not re.match(r"^[A-Z][a-z]+ \d{1,2}, \d{4}$", l)]
        jobs = []
        for idx, (name, start) in enumerate(roles):
            end = roles[idx + 1][1] if idx + 1 < len(roles) else tail_start
            body = intro[:1] + [name] + [l for l in lines[start + 1:end] if not DROP_LINE.search(l)]
            jobs.append(build(name.title() if name.isupper() else name, body, f"garki-{slugify(url.rstrip('/').rsplit('/', 1)[-1])}-{slugify(name)}"))
        return jobs

    body_end = tail_start
    body = [l for l in lines[:body_end] if not DROP_LINE.search(l) and l.lower() != "vacancies"
            and not re.match(r"^[A-Z][a-z]+ \d{1,2}, \d{4}$", l)]
    title = _title_from_post(list_title) if list_title else "Vacancy"
    for l in body:  # a bare role line such as "Internal Auditor" matches the post title: prefer it
        if slugify(l) == slugify(title) or slugify(l) + "s" == slugify(title):
            title = l
            break
    return [build(title, body, f"garki-{slugify(url.rstrip('/').rsplit('/', 1)[-1])}")]


class GarkiScraper(BaseScraper):
    slug = "garki-hospital"
    name = "Garki Hospital, Abuja"

    def fetch(self) -> list[JobPayload]:
        client = HttpClient()
        guard = RobotsGuard(client)
        jobs: list[JobPayload] = []
        self.last_listings_complete = False
        try:
            html = polite_get_text(client, guard, LIST_URL)
            if not html:
                return []
            posts = parse_list(html)[:MAX_POSTS]
            complete = True
            for post in posts:
                page = polite_get_text(client, guard, post["url"])
                if page is None:
                    complete = False
                    continue
                jobs.extend(parse_post(page, post["url"], post["title"], post["date"]))
            self.last_listings_complete = complete and bool(posts)
        finally:
            client.close()
        return jobs
