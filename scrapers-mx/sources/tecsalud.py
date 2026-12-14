"""TecSalud (Tecnológico de Monterrey: Hospital San José, Zambrano Hellion...) vía jobs.tec.mx (SuccessFactors).

Lista: `https://jobs.tec.mx/sitemap.xml` (todas las marcas del Tec); aquí solo `/tec-salud/job/` (las del Tec,
PrepaTec y Tecmilenio son de Empleo Educación: el filtro por marca está en `BRANDS`). Ficha: microdata schema.org
(`datePosted`, `validThrough`, título, descripción completa).
robots.txt (revisado 14/12/2026): prohíbe /services/, /applybutton/, /talentcommunity/, /preapply/, /emailsubscribe/;
permite la ficha y el sitemap. Petición normal (sin navegador), >= 2 s entre peticiones, UA honesto.
Solo puestos clínicos/asistenciales; sin descripción real (< 200 caracteres) no se publica. La candidatura es la ficha
oficial (nunca /talentcommunity/apply). Se deduplica por título + ciudad (hay puestos repetidos).
"""
from __future__ import annotations

import re
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import unquote

from bs4 import BeautifulSoup

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from common.normalize import guess_contract, guess_district, guess_profession, html_to_text, is_clinical_title, norm, normalize_title
from common.robots import RobotsGuard, polite_get_text
from common.sanitize import strip_contacts

SITEMAP = "https://jobs.tec.mx/sitemap.xml"
BRANDS = ("/tec-salud/job/",)  # Tec / PrepaTec / Tecmilenio -> Empleo Educación (no lanzado)
MIN_DESCRIPTION = 200
GENDER_RE = re.compile(r"/(?:a|o|as|os)\b")


def sitemap_urls(xml: str, brands: tuple[str, ...] = BRANDS) -> list[str]:
    urls: list[str] = []
    for loc in re.findall(r"<loc>\s*([^<]+?)\s*</loc>", xml):
        if any(b in loc for b in brands) and loc not in urls:
            urls.append(loc)
    return urls


def _date(value: str | None) -> str | None:
    """«Thu Dec 03 00:00:00 UTC 2026» -> 2026-12-03."""
    if not value:
        return None
    for fmt in ("%a %b %d %H:%M:%S %Z %Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(value.strip(), fmt).date().isoformat()
        except ValueError:
            continue
    try:
        return parsedate_to_datetime(value).date().isoformat()
    except (TypeError, ValueError):
        return None


def parse_job(html: str, url: str, now: datetime | None = None) -> JobPayload | None:
    now = now or datetime.now(timezone.utc)
    soup = BeautifulSoup(html, "html.parser")
    shell = soup.select_one(".jobDisplayShell") or soup
    title_el = shell.select_one("[itemprop=title]")
    desc_el = shell.select_one("[itemprop=description]")
    if not title_el or not desc_el:
        return None
    title = normalize_title(title_el.get_text(" ", strip=True))
    if not title or not is_clinical_title(title):
        return None
    meta = {m.get("itemprop"): m.get("content") for m in shell.select("meta[itemprop]")}
    expires = _date(meta.get("validThrough"))
    if expires and expires < now.date().isoformat():
        return None
    description = strip_contacts(html_to_text(str(desc_el)))
    description = re.sub(r"[ \t]+", " ", description)
    description = re.sub(r"\n[ \t]*\n(?:[ \t]*\n)+", "\n\n", description).strip()
    if len(description) < MIN_DESCRIPTION:
        return None
    locality = (meta.get("streetAddress") or "").strip()
    city = re.sub(r",\s*MX$", "", locality).strip() or None
    state = guess_district(locality)
    if state == "México":  # URL: /tec-salud/job/<Ciudad>-<Título>/<id>/
        state = guess_district(unquote(url).split("/job/")[-1].split("-")[0])
    job_id = url.rstrip("/").rsplit("/", 1)[-1]
    return JobPayload(
        title=title,
        company="TecSalud",
        location_district=state,
        location_concelho=city,
        profession=guess_profession(title),
        specialty=None,
        sector="privado",
        contract_type=guess_contract(description[:1500]),
        description=description,
        requirements=None,
        salary=None,
        application_url=url,
        source="tecsalud",
        source_id=job_id,
        published_at=_date(meta.get("datePosted")),
        expires_at=expires,
    )


def dedupe(jobs: list[JobPayload]) -> list[JobPayload]:
    """Misma empresa + título + ciudad: se queda la más reciente."""
    best: dict[str, JobPayload] = {}
    for job in jobs:
        title_key = norm(GENDER_RE.sub("", job.title))
        key = f"{norm(job.company)}|{title_key}|{norm(job.location_concelho or job.location_district)}"
        old = best.get(key)
        if old is None or (job.published_at or "") > (old.published_at or ""):
            best[key] = job
    return list(best.values())


class TecSaludScraper(BaseScraper):
    slug = "tecsalud"
    name = "TecSalud (jobs.tec.mx)"
    last_listings_complete = True

    def fetch(self) -> list[JobPayload]:
        client = HttpClient()
        guard = RobotsGuard(client)
        jobs: list[JobPayload] = []
        try:
            xml = polite_get_text(client, guard, SITEMAP)
            if not xml:
                return []
            for url in sitemap_urls(xml):
                try:
                    html = polite_get_text(client, guard, url)
                except Exception as exc:  # noqa: BLE001 - una ficha rota no tumba la corrida
                    print(f"[tecsalud] {url}: {exc}")
                    self.last_listings_complete = False
                    continue
                job = parse_job(html, url) if html else None
                if job:
                    jobs.append(job)
        finally:
            client.close()
        return dedupe(jobs)
