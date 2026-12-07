"""Diaverum Portugal — clínicas de hemodiálise.

07/12/2026: a Diaverum trocou o SAP SuccessFactors (careers.diaverum.com/search/…, agora 404) pela Teamtailor,
com um site por país. Portugal: https://careersportugal.diaverum.com — lista em /jobs e feed RSS em /jobs.rss
(title, link, description HTML, pubDate, tt:locations/tt:location com tt:city). Lemos o RSS (um pedido).
Quando o feed vem vazio e a página /jobs diz «não há vagas em aberto», a listagem conta como completa e as vagas
antigas (links do SuccessFactors, mortos) expiram; noutros casos de feed vazio não se expira nada.
Os títulos podem vir em inglês ("Hemodialysis Nurse"), tal como a Diaverum os publica.
"""
from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from common.normalize import guess_contract, html_to_text
from sources._farmacia_pt import resolve_place

BASE = "https://careersportugal.diaverum.com"
FEED_URL = f"{BASE}/jobs.rss"
COMPANY = "Diaverum"
TT_NS = "https://teamtailor.com/locations"
_EMPTY_RE = re.compile(r"n[ãa]o h[áa] vagas em aberto|no open (positions|jobs)", re.I)

_PROFESSIONS = [
    (re.compile(r"nurse|enferm", re.I), "Enfermagem"),
    (re.compile(r"support worker|auxiliar|assistant", re.I), "Auxiliares"),
    (re.compile(r"physician|doctor|m[eé]dic|nephrolog", re.I), "Medicina"),
]
_NOT_HEALTH = re.compile(r"\bHR\b|human resources|administrative|finance|account|IT |sales", re.I)


def profession_for(title: str) -> str | None:
    for pattern, profession in _PROFESSIONS:
        if pattern.search(title):
            return profession
    return None


def parse_feed(xml_text: str) -> list[dict]:
    root = ET.fromstring(xml_text.encode("utf-8") if isinstance(xml_text, str) else xml_text)
    items: list[dict] = []
    for item in root.iter("item"):
        cities = [(c.text or "").strip() for c in item.iter(f"{{{TT_NS}}}city") if (c.text or "").strip()]
        names = [(c.text or "").strip() for c in item.iter(f"{{{TT_NS}}}name") if (c.text or "").strip()]
        items.append({
            "title": re.sub(r"\s+", " ", item.findtext("title") or "").strip(),
            "link": (item.findtext("link") or "").strip(),
            "guid": (item.findtext("guid") or "").strip(),
            "description": item.findtext("description") or "",
            "pubDate": (item.findtext("pubDate") or "").strip(),
            "city": (cities or names or [""])[0],
        })
    return items


def _iso(pub: str) -> str | None:
    try:
        return parsedate_to_datetime(pub).isoformat() if pub else None
    except (TypeError, ValueError):
        return None


def parse_item(item: dict) -> JobPayload | None:
    title = item["title"]
    profession = profession_for(title)
    if not title or not item["link"] or not profession or _NOT_HEALTH.search(title):
        return None
    place = resolve_place(item["city"].split(",")[0].strip()) if item["city"] else None
    if not place:
        return None
    district, concelho = place
    description = html_to_text(item["description"]).strip()
    m = re.search(r"/jobs/(\d+)", item["link"])
    source_id = m.group(1) if m else (item["guid"] or item["link"])
    return JobPayload(
        title=title,
        company=COMPANY,
        location_district=district,
        location_concelho=concelho,
        profession=profession,
        specialty="Hemodiálise",
        sector="privado",
        contract_type=guess_contract(f"{title} {description[:600]}"),
        description=(description or title)[:8000],
        requirements=None,
        salary=None,
        application_url=item["link"],
        source=DiaverumScraper.slug,
        source_id=f"tt-{source_id}",
        published_at=_iso(item["pubDate"]),
    )


class DiaverumScraper(BaseScraper):
    slug = "diaverum"
    name = "Diaverum (hemodiálise)"
    last_listings_complete = False

    def fetch(self) -> list[JobPayload]:
        client = HttpClient(min_interval=1.0)
        try:
            items = parse_feed(client.get_text(FEED_URL))
            if items:
                self.last_listings_complete = True
            else:
                # Feed vazio: só é «completo» se a página confirmar que não há vagas.
                self.last_listings_complete = bool(_EMPTY_RE.search(client.get_text(f"{BASE}/jobs")))
        finally:
            client.close()
        return [job for job in (parse_item(item) for item in items) if job]
