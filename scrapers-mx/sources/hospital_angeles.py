"""Hospital Ángeles (Grupo Ángeles, hospitales privados): portal de talento talento.hospitalangeles.com.

Lista: sitemap WordPress `/job_listing-sitemap.xml` (una URL `/trabajo/<slug>/` por vacante); no se usa el
«load more» (admin-ajax). Cada ficha trae JSON-LD `JobPosting` (título, fechas, localidad, descripción HTML).
robots.txt (revisado 14/12/2026): `User-agent: *`, `Disallow: /wp/wp-admin/` (salvo admin-ajax) y `Disallow:` vacío;
sin Crawl-delay. Se respeta un intervalo de 2 s entre peticiones. Solo funciones sanitarias (se descartan
seguridad, mantenimiento, comercial, RR. HH.). Sin descripción completa (< 200 caracteres) no se publica.
La URL de candidatura es la ficha oficial en talento.hospitalangeles.com (nunca un correo).
"""
from __future__ import annotations

import json
import re
from datetime import datetime, timezone

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from common.normalize import guess_contract, guess_district, guess_profession, html_to_text, is_non_health_title, norm
from common.robots import RobotsGuard, polite_get_text
from common.sanitize import strip_contacts

BASE = "https://talento.hospitalangeles.com"
SITEMAP = f"{BASE}/job_listing-sitemap.xml"
MIN_DESCRIPTION = 200

# Hospitales cuyo nombre no incluye la ciudad (-> estado).
HOSPITAL_STATE = {
    "pedregal": "Ciudad de México", "acoxpa": "Ciudad de México", "metropolitano": "Ciudad de México",
    "clinica londres": "Ciudad de México", "mocel": "Ciudad de México", "roma": "Ciudad de México",
    "lindavista": "Ciudad de México", "universidad": "Ciudad de México", "del carmen": "Jalisco",
    "interlomas": "Estado de México", "lomas": "Estado de México", "mexico": "Ciudad de México",
    "puebla": "Puebla", "leon": "Guanajuato", "culiacan": "Sinaloa", "chihuahua": "Chihuahua",
    "tampico": "Tamaulipas", "torreon": "Coahuila", "tijuana": "Baja California", "mexicali": "Baja California",
    "xalapa": "Veracruz", "morelia": "Michoacán", "queretaro": "Querétaro", "merida": "Yucatán",
    "villahermosa": "Tabasco", "cancun": "Quintana Roo", "pachuca": "Hidalgo", "potosi": "San Luis Potosí",
    "saltillo": "Coahuila", "cuernavaca": "Morelos", "guadalajara": "Jalisco", "monterrey": "Nuevo León",
}


def sitemap_urls(xml: str) -> list[str]:
    urls: list[str] = []
    for loc in re.findall(r"<loc>\s*([^<]+?)\s*</loc>", xml):
        if "/trabajo/" in loc and loc not in urls:
            urls.append(loc)
    return urls


def job_posting(html: str) -> dict | None:
    for raw in re.findall(r"<script[^>]*ld\+json[^>]*>(.*?)</script>", html, re.S | re.I):
        try:
            data = json.loads(raw)
        except ValueError:
            continue
        for item in data if isinstance(data, list) else [data]:
            if isinstance(item, dict) and item.get("@type") == "JobPosting":
                return item
    return None


def _iso_date(value: str | None) -> str | None:
    return value[:10] if value and re.match(r"\d{4}-\d{2}-\d{2}", value) else None


def _state(locality: str, organization: str, title: str) -> tuple[str, str | None]:
    state = guess_district(locality)
    if state == "México":
        state = guess_district(organization)
    if state == "México":
        key = norm(organization)
        for needle, name in HOSPITAL_STATE.items():
            if needle in key:
                state = name
                break
    return state, (locality.title() if locality else None)


def _company(name: str) -> str:
    name = re.sub(r"(?i)^hospital(?:es)?\s+[aá]ngeles\b", "Hospital Ángeles", name.strip().title())
    name = re.sub(r"\b(De|Del|La|Las|Los)\b", lambda m: m.group(1).lower(), name)
    for plain, accented in (("Mexico", "México"), ("Culiacan", "Culiacán"), ("Torreon", "Torreón"), ("Queretaro", "Querétaro"), ("Merida", "Mérida"), ("Potosi", "Potosí")):
        name = name.replace(plain, accented)
    return name


def _tidy(text: str) -> str:
    return re.sub(r"(?m)^-\s*\n+", "- ", text)


def _requirements(text: str) -> str | None:
    m = re.search(r"(?is)\brequisitos:?\s*\n(.+?)(?:\n\s*(?:beneficios|ofrecemos|principales habilidades|que ofrecemos)\b|\Z)", text)
    return m.group(1).strip() if m else None


def parse_job(html: str, url: str, now: datetime | None = None) -> JobPayload | None:
    data = job_posting(html)
    if not data:
        return None
    now = now or datetime.now(timezone.utc)
    title = html_to_text(str(data.get("title") or "")).strip()
    if not title or is_non_health_title(title):
        return None
    expires = data.get("validThrough")
    if expires:
        try:
            if datetime.fromisoformat(expires.replace("Z", "+00:00")) < now:
                return None
        except ValueError:
            pass
    description = _tidy(strip_contacts(html_to_text(data.get("description") or "")))
    if len(description) < MIN_DESCRIPTION:
        return None
    organization = (data.get("hiringOrganization") or {}).get("name") or "Hospital Ángeles"
    organization = _company(organization)
    address = ((data.get("jobLocation") or {}).get("address") or {}) if isinstance(data.get("jobLocation"), dict) else {}
    locality = (address.get("addressLocality") or "").strip()
    state, city = _state(locality, organization, title)
    slug = url.rstrip("/").rsplit("/", 1)[-1]
    profession = guess_profession(title)
    if profession == "Otros":
        return None
    return JobPayload(
        title=title.title() if title.isupper() else title,
        company=organization,
        location_district=state,
        location_concelho=city,
        profession=profession,
        specialty=None,
        sector="privado",
        contract_type=guess_contract(str(data.get("employmentType") or "")) or guess_contract(description),
        description=description,
        requirements=_requirements(description),
        salary=None,
        application_url=url,
        source="hospital-angeles",
        source_id=slug,
        published_at=_iso_date(data.get("datePosted")),
        expires_at=_iso_date(expires),
    )


class HospitalAngelesScraper(BaseScraper):
    slug = "hospital-angeles"
    name = "Hospital Ángeles (talento)"
    last_listings_complete = True

    def fetch(self) -> list[JobPayload]:
        client = HttpClient()
        guard = RobotsGuard(client)
        jobs: list[JobPayload] = []
        try:
            xml = polite_get_text(client, guard, SITEMAP)
            if not xml:
                return []
            urls = sitemap_urls(xml)
            for url in urls:
                try:
                    html = polite_get_text(client, guard, url)
                except Exception as exc:  # noqa: BLE001 — una ficha rota no tumba la corrida
                    print(f"[hospital-angeles] {url}: {exc}")
                    self.last_listings_complete = False
                    continue
                job = parse_job(html, url) if html else None
                if job:
                    jobs.append(job)
        finally:
            client.close()
        return jobs
