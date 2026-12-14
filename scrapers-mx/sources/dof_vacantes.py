"""DOF «Vacantes» (Diario Oficial de la Federación): convocatorias de plazas de la administración federal.

Feed: https://dof.gob.mx/sumario_vacantes.xml (RSS 2.0, ISO-8859-1). Cada ítem enlaza a `/vacantes/<n>/<m>.html`.
robots.txt de dof.gob.mx (revisado 14/12/2026): `User-agent: *` con Disallow de `nota_to_doc.php`, `copias_cert.php`,
`nota_detalle.php`, `nota_detalle_popup.php` y de `index*.php` por fecha; `/vacantes/` y el feed NO están bloqueados.
Los enlaces `nota_detalle.php` que pudiera traer un ítem se descartan (robots). Solo se publica una vacante con su
ficha completa (>= 200 caracteres de texto) y solo si es de perfil sanitario. El 14/12/2026 el feed tiene 0 ítems.
`last_listings_complete = False`: el feed solo trae lo vigente del día.
"""
from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from datetime import datetime
from email.utils import parsedate_to_datetime

from bs4 import BeautifulSoup

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from common.normalize import guess_district, guess_profession, html_to_text, is_non_health_title
from common.robots import RobotsGuard
from common.sanitize import strip_contacts

FEED = "https://dof.gob.mx/sumario_vacantes.xml"
MIN_DESCRIPTION = 200


def _get_latin1(client: HttpClient, url: str) -> str:
    client._throttle()  # noqa: SLF001
    response = client.client.get(url)
    response.raise_for_status()
    return response.content.decode("iso-8859-1", errors="replace")


def parse_feed(xml: str) -> list[dict]:
    root = ET.fromstring(re.sub(r"^<\?xml[^>]*\?>", "", xml.strip()))
    items = []
    for item in root.iter("item"):
        items.append({
            "title": (item.findtext("title") or "").strip(),
            "link": (item.findtext("link") or "").strip(),
            "description": (item.findtext("description") or "").strip(),
            "pubDate": (item.findtext("pubDate") or "").strip(),
        })
    return items


def parse_vacancy(item: dict, html: str) -> JobPayload | None:
    soup = BeautifulSoup(html, "lxml")
    body = soup.select_one("#DivDetalleNota, .Vacante, article, main") or soup.body
    text = strip_contacts(html_to_text(str(body))) if body else ""
    if len(text) < MIN_DESCRIPTION or is_non_health_title(item["title"]):
        return None
    profession = guess_profession(item["title"])
    if profession == "Otros":
        return None
    published = None
    if item["pubDate"]:
        try:
            published = parsedate_to_datetime(item["pubDate"]).date().isoformat()
        except (TypeError, ValueError):
            published = None
    link = item["link"]
    return JobPayload(
        title=item["title"], company="Administración Pública Federal (DOF)",
        location_district=guess_district(text[:400]), location_concelho=None, profession=profession,
        specialty=None, sector="publico", contract_type=None, description=text, requirements=None, salary=None,
        application_url=link, source="dof-vacantes", source_id=link.rstrip("/").rsplit("/", 2)[-2] + "-" + link.rstrip("/").rsplit("/", 1)[-1].replace(".html", ""),
        published_at=published,
    )


class DofVacantesScraper(BaseScraper):
    slug = "dof-vacantes"
    name = "DOF Vacantes"
    last_listings_complete = False

    def fetch(self) -> list[JobPayload]:
        client = HttpClient()
        guard = RobotsGuard(client)
        jobs: list[JobPayload] = []
        try:
            if not guard.allowed(FEED):
                print("[dof-vacantes] feed disallowed by robots")
                return []
            for item in parse_feed(_get_latin1(client, FEED)):
                if "/vacantes/" not in item["link"] or not guard.allowed(item["link"]):
                    continue
                job = parse_vacancy(item, _get_latin1(client, item["link"]))
                if job:
                    jobs.append(job)
        finally:
            client.close()
        return jobs
