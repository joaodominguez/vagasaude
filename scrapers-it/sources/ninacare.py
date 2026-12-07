"""Ninacare (ninacare.it): piattaforma di annunci socio-sanitari (Senex Srl, Bari).

07/12/2026: Ninacare (Valentina de Caro) ci ha dato il feed XML ufficiale per Offerte Sanità:
https://api.ninacare.it/v1/offerte_sanita/feed — formato tipo Indeed (<source><job>…</job></source>), solo annunci
attivi. Offerte Sanità li mostra come aggregatore e rimanda alla scheda su ninacare.it (url del feed, già con
utm_source=offerte_sanita) per la candidatura.

Campi usati: title, date, referencenumber, url, company, city, state (sigla provincia), country, description (HTML),
category (profilo), jobtype (orario), salary («€1.800,00 / mese»), education.
"""
from __future__ import annotations

import re
import xml.etree.ElementTree as ET

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from common.normalize import SIGLA_TO_REGION, guess_contract, html_to_text

from . import _it_priv as P

FEED_URL = "https://api.ninacare.it/v1/offerte_sanita/feed"
MIN_FEED_JOBS = 20  # sotto questa soglia il feed è considerato incompleto (non far scadere gli altri)

_TITLE_PLACE_RE = re.compile(r"\s*[-–|]\s*([^-–|()]+?)\s*\(([^()]*)\)\s*$")  # «… - Udine (Udine)»: città, provincia
_SALARY_RE = re.compile(r"€\s*([\d.]+,\d{2})\s*(?:-\s*€\s*([\d.]+,\d{2}))?\s*/\s*(\w+)", re.I)


def parse_feed(xml_text: str) -> list[dict]:
    root = ET.fromstring(xml_text.encode("utf-8") if isinstance(xml_text, str) else xml_text)
    return [{child.tag: (child.text or "").strip() for child in job} for job in root.iter("job")]


def clean_title(title: str) -> str:
    title = re.sub(r"\s+", " ", title or "").strip(" |-–")
    short = _TITLE_PLACE_RE.sub("", title).strip(" |-–")
    return short or title


def location(item: dict) -> tuple[str | None, str]:
    """(città, regione): sigla di provincia del feed; senza città/sigla, il «- Città (Provincia)» in fondo al titolo."""
    city = P.tidy_city(item.get("city"))
    province = item.get("state") or ""
    m = _TITLE_PLACE_RE.search(item.get("title") or "")
    if not city and m:
        city = P.tidy_city(m.group(1))
    if not province and m:
        province = m.group(2)
    region = SIGLA_TO_REGION.get(province.strip().upper()) if len(province.strip()) == 2 else None
    return city, region or P.region_label(city, province or None)


def salary_text(raw: str | None) -> str | None:
    m = _SALARY_RE.search(raw or "")
    if not m:
        return None
    low, high, unit = m.group(1), m.group(2), m.group(3).lower()
    if low.startswith("0,") and not high:
        return None
    value = f"{low} – {high} €" if high else f"{low} €"
    return f"{value} / {unit}"


def summary_lines(item: dict) -> list[str]:
    lines: list[str] = []
    if item.get("jobtype"):
        lines.append(f"Orario: {item['jobtype']}")
    salary = salary_text(item.get("salary"))
    if salary:
        lines.append(f"Retribuzione: {salary}")
    if item.get("education"):
        lines.append(f"Titolo richiesto: {item['education'].capitalize()}")
    return lines


def parse_job(item: dict, stats: dict | None = None) -> JobPayload | None:
    stats = stats if stats is not None else {}

    def skip(reason: str) -> None:
        stats[reason] = stats.get(reason, 0) + 1

    raw_title = item.get("title") or ""
    ref = item.get("referencenumber") or item.get("requisitionid") or ""
    url = item.get("url") or ""
    if not raw_title or not ref or not url:
        skip("no_data")
        return None
    title = clean_title(raw_title)
    if P.is_talent_pool(title):
        skip("talent_pool")
        return None
    category = item.get("category") or ""
    profession = P.classify(f"{category} {title}") or P.classify(title)
    if profession is None:
        skip("not_clinical")
        return None
    if not P.is_italy(item.get("country") or "IT"):
        skip("not_italy")
        return None
    city, district = location(item)
    if district == "Italia":
        skip("no_region")
        return None
    body = P.clean_text(html_to_text(item.get("description") or ""))
    if len(body) < P.MIN_BODY:
        skip("thin")
        return None
    head = summary_lines(item)
    description = "\n".join(head) + ("\n\n" if head else "") + body
    return JobPayload(
        title=P.pretty_title(title),
        company=(item.get("company") or "Ninacare").strip(),
        location_district=district,
        location_concelho=city,
        profession=profession,
        specialty=None,
        sector=P.SECTOR,
        contract_type=guess_contract(f"{title}\n{body[:800]}"),
        description=description[: P.MAX_DESCRIPTION],
        requirements=None,
        salary=salary_text(item.get("salary")),
        application_url=url,
        source=NinacareScraper.slug,
        source_id=f"ninacare-{ref}",
        published_at=P.iso_datetime((item.get("date") or "").replace(" ", "T")),
    )


class NinacareScraper(BaseScraper):
    slug = "ninacare"
    name = "Ninacare - Annunci di lavoro"
    last_listings_complete = True

    def __init__(self) -> None:
        self.stats: dict = {}

    def fetch(self) -> list[JobPayload]:
        client = HttpClient(min_interval=1.0)
        try:
            items = parse_feed(client.get_text(FEED_URL))
        finally:
            client.close()
        self.stats["listed"] = len(items)
        jobs = [job for job in (parse_job(item, self.stats) for item in items) if job]
        self.stats["published"] = len(jobs)
        self.last_listings_complete = len(items) >= MIN_FEED_JOBS
        return jobs
