"""Pandapé (ATS de Computrabajo) para las cuentas de salud de México: Laboratorio Médico Polanco (lmpolanco),
AXA Keralty (axa-keralty) y Médica Sur (medicasur). Una fuente por empleador (cada una expira por separado).

Lista `https://<cuenta>.pandape.computrabajo.com/Vacancies?PageNumber=N` (20 por página; `#hdn_isLast`); ficha
`/Detail/{id}` con JSON-LD JobPosting (sin validThrough: la vacante caduca al salir de la lista).
robots.txt (Brave, 14/12/2026): `Allow: /`, `Disallow: /Apply/`. NUNCA se pide /Apply/: la candidatura es la ficha.
Acceso: primero petición normal; si da 403 (awselb al UA del bot) se usa el Brave del Mac (common/brave.py), una
visita por URL, >= 3 s entre páginas, y se PARA ante desafío/captcha/login (nunca se salta). Autorizado por el usuario
el 14/12/2026 («todas esas vacantes nuevas»).
Filtro: solo puestos clínicos/asistenciales (los empleadores tienen también administrativos y comerciales). Se
deduplica por empresa + título + ciudad ANTES de abrir las fichas. Sin descripción real (< 200 caracteres) no se publica.
Caché en disco de fichas (~/.cache/vagasaude/pandape_mx_details.json, 12 h): una visita por URL aunque se repita la corrida.
"""
from __future__ import annotations

import json
import os
import re
import time
from pathlib import Path
from typing import Any

import httpx
from bs4 import BeautifulSoup

from common.brave import BraveBlocked, BraveSession
from common.http import DEFAULT_HEADERS
from common.models import BaseScraper, JobPayload
from common.normalize import disambiguate_titles, guess_contract, guess_district, guess_profession, html_to_text, is_clinical_title, norm, normalize_title
from common.robots import RobotsRules
from common.sanitize import strip_contacts

MIN_DESCRIPTION = 200
MAX_PAGES = 80
CACHE_TTL = 12 * 3600
CACHE_PATH = Path(os.environ.get("PANDAPE_MX_CACHE", "~/.cache/vagasaude/pandape_mx_details.json")).expanduser()
DETAIL_RE = re.compile(r"/Detail/(\d+)", re.I)
JSONLD_RE = re.compile(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>', re.S | re.I)
ICON_FIELDS = {
    "icon-location-pin-1": "location", "icon-buildings": "work_mode", "icon-building-house": "work_mode",
    "icon-clock": "schedule", "icon-candidates": "positions", "icon-users-1": "positions",
    "icon-sheet": "contract", "icon-wallet": "salary",
}


def _clean(text: str | None) -> str:
    return re.sub(r"\s+", " ", text or "").strip()


def parse_listing_page(html: str) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    soup = BeautifulSoup(html, "html.parser")
    items: list[dict[str, Any]] = []
    seen: set[str] = set()
    for card in soup.select("a.card-vacancy[href]"):
        m = DETAIL_RE.search(card.get("href") or "")
        if not m or m.group(1) in seen:
            continue
        seen.add(m.group(1))
        title_el = card.select_one("h3, h2")
        item: dict[str, Any] = {"id": m.group(1), "title": _clean(title_el.get("title") or title_el.get_text(" ", strip=True)) if title_el else ""}
        for div in card.select(".vacancy-detail .d-flex > div"):
            icon = div.select_one("i.icon")
            field = next((ICON_FIELDS[c] for c in (icon.get("class") or []) if c in ICON_FIELDS), None) if icon else None
            if field and field not in item:
                item[field] = _clean(div.get_text(" ", strip=True)) or None
        items.append(item)
    last = soup.select_one("#hdn_isLast")
    total = soup.select_one("#subTotal")
    meta = {
        "is_last": (last.get("value") or "").strip().lower() == "true" if last is not None else None,
        "total": int(re.sub(r"\D", "", total.get_text()) or 0) if total else None,
    }
    return items, meta


def _jsonld(html: str) -> dict[str, Any] | None:
    for m in JSONLD_RE.finditer(html):
        try:
            data = json.loads(m.group(1))
        except ValueError:
            continue
        for c in data if isinstance(data, list) else [data]:
            if isinstance(c, dict) and c.get("@type") == "JobPosting":
                return c
    return None


def format_salary(base: Any) -> str | None:
    if not isinstance(base, dict):
        return None
    value = base.get("value") if isinstance(base.get("value"), dict) else {}
    lo, hi = value.get("minValue"), value.get("maxValue")
    unit = {"HOUR": "hora", "DAY": "día", "WEEK": "semana", "MONTH": "mes", "YEAR": "año"}.get(str(value.get("unitText") or "").upper(), "")
    fmt = lambda n: f"${float(n):,.0f}"  # noqa: E731
    if lo and hi and float(hi) > float(lo):
        text = f"{fmt(lo)} – {fmt(hi)} MXN"
    elif lo or hi:
        text = f"{fmt(lo or hi)} MXN"
    else:
        return None
    return f"{text} al {unit}" if unit else text


def parse_detail(html: str, url: str, job_id: str, source: str, default_company: str, card: dict[str, Any] | None = None) -> JobPayload | None:
    ld = _jsonld(html)
    if not ld:
        return None
    card = card or {}
    title = normalize_title(_clean(ld.get("title") or card.get("title")))
    if not title or not is_clinical_title(title):
        return None
    description = strip_contacts(html_to_text(str(ld.get("description") or "")))
    description = re.sub(r"[ \t]+", " ", description)
    description = re.sub(r"\n\s*\n(?:\s*\n)+", "\n\n", description).strip()
    if len(description) < MIN_DESCRIPTION:
        return None
    country = str(((ld.get("jobLocation") or {}).get("address") or {}).get("addressCountry") if isinstance(ld.get("jobLocation"), dict) and isinstance((ld.get("jobLocation") or {}).get("address"), dict) else "").strip().upper()
    if country and country not in ("MX", "MEX", "MÉXICO", "MEXICO", "NONE"):
        return None  # solo vacantes de México (p. ej. Bupa tiene operaciones fuera)
    org = ld.get("hiringOrganization") if isinstance(ld.get("hiringOrganization"), dict) else {}
    company = _clean(org.get("name")) or default_company
    place = ld.get("jobLocation") if isinstance(ld.get("jobLocation"), dict) else {}
    address = place.get("address") if isinstance(place.get("address"), dict) else {}
    city = _clean(address.get("addressLocality")) or _clean(card.get("location")) or None
    region = _clean(address.get("addressRegion"))
    state = guess_district(city, region)
    contract = guess_contract(card.get("contract")) or guess_contract(card.get("schedule")) or guess_contract(str(ld.get("employmentType") or "").replace("_", " "))
    posted = str(ld.get("datePosted") or "")[:10]
    return JobPayload(
        title=title, company=company, location_district=state, location_concelho=city,
        profession=guess_profession(title), specialty=None, sector="privado", contract_type=contract,
        description=description, requirements=None, salary=format_salary(ld.get("baseSalary")),
        application_url=url,  # la ficha /Detail/{id}, nunca /Apply/
        source=source, source_id=job_id, published_at=posted if re.match(r"\d{4}-\d{2}-\d{2}$", posted) else None,
    )


def dedupe_cards(cards: list[dict[str, Any]], company: str) -> list[dict[str, Any]]:
    """Misma empresa + título + ciudad: se conserva la primera (la lista viene de la más reciente a la más antigua)."""
    seen: set[str] = set()
    out: list[dict[str, Any]] = []
    for card in cards:
        key = f"{norm(company)}|{norm(card.get('title', ''))}|{norm(card.get('location') or '')}"
        if key not in seen:
            seen.add(key)
            out.append(card)
    return out


class _Cache:
    def __init__(self) -> None:
        try:
            self.data = json.loads(CACHE_PATH.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            self.data = {}

    def get(self, key: str) -> str | None:
        hit = self.data.get(key)
        return hit["html"] if hit and time.time() - hit["at"] < CACHE_TTL else None

    def put(self, key: str, html: str) -> None:
        self.data[key] = {"at": time.time(), "html": html}
        try:
            CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
            CACHE_PATH.write_text(json.dumps(self.data), encoding="utf-8")
        except OSError:
            pass


class PandapeMxScraper(BaseScraper):
    tenant: str
    default_company: str
    last_listings_complete = True
    extra_exclude: re.Pattern | None = None  # títulos que esta cuenta no publica (camilleros, coberturas temporales...)
    use_default_company = False  # nombre de empresa fijo (el del ATS trae «SA de CV», mayúsculas o sin tildes)
    min_interval = 3.0  # segundos entre páginas en Brave (las cuentas nuevas, 14/12: >= 5 s)
    title_filter = None  # callable(título) -> bool que sustituye a is_clinical_title (cuentas con muchos puestos no sanitarios)

    def _fetcher(self, brave: BraveSession | None):
        base = f"https://{self.tenant}.pandape.computrabajo.com"
        cache = _Cache()

        def get(path: str, use_cache: bool = False) -> str | None:
            url = base + path
            if use_cache and (hit := cache.get(url)):
                return hit
            if brave is not None:
                status, html, _ = brave.get(url)
            else:
                time.sleep(3.0)
                r = httpx.get(url, headers=DEFAULT_HEADERS, timeout=30, follow_redirects=True)
                if r.status_code in (403, 429):
                    raise BraveBlocked(f"{r.status_code} en {url}")
                r.raise_for_status()
                status, html = r.status_code, r.text
            if status == 404:
                return None
            if use_cache:
                cache.put(url, html)
            return html

        return base, get

    def fetch(self) -> list[JobPayload]:
        base = f"https://{self.tenant}.pandape.computrabajo.com"
        # 1.º petición normal; si da 403, Brave (una sola sesión para toda la cuenta).
        try:
            r = httpx.get(f"{base}/Vacancies", headers=DEFAULT_HEADERS, timeout=30, follow_redirects=True)
            needs_brave = r.status_code in (403, 429)
            if not needs_brave:
                r.raise_for_status()
        except httpx.HTTPError as exc:
            print(f"[{self.slug}] petición normal falló ({exc}); se prueba Brave")
            needs_brave = True
        if not needs_brave:
            return self._run(None)
        print(f"[{self.slug}] petición normal 403 (awselb): Brave del Mac, ritmo lento")
        with BraveSession(min_interval=self.min_interval) as brave:
            return self._run(brave)

    def _run(self, brave: BraveSession | None) -> list[JobPayload]:
        base, get = self._fetcher(brave)
        robots_txt = get("/robots.txt")
        rules = RobotsRules(robots_txt or "")
        if robots_txt is None:
            raise RuntimeError("robots.txt no legible: se para")
        cards: list[dict[str, Any]] = []
        total = None
        try:
            for page in range(1, MAX_PAGES + 1):
                path = f"/Vacancies?PageNumber={page}"
                if not rules.allowed(path):
                    raise RuntimeError("robots.txt no permite la lista")
                html = get(path)
                items, meta = parse_listing_page(html or "")
                total = meta["total"] or total
                cards += items
                if not items or meta["is_last"] is not False:
                    break
            else:
                self.last_listings_complete = False
        except BraveBlocked as exc:
            print(f"[{self.slug}] PARADO en la lista: {exc}")
            return []  # sin lista completa no se ingiere nada
        unique = {c["id"]: c for c in cards}
        is_wanted = self.title_filter or is_clinical_title
        clinical = [c for c in unique.values() if is_wanted(c["title"]) and not (self.extra_exclude and self.extra_exclude.search(norm(c["title"])))]
        todo = dedupe_cards(clinical, self.default_company)
        print(f"[{self.slug}] lista: {len(unique)} (contador {total}), clínicas {len(clinical)}, tras dedupe {len(todo)}")
        jobs: list[JobPayload] = []
        for card in todo:
            path = f"/Detail/{card['id']}"
            if not rules.allowed(path):
                continue
            try:
                html = get(path, use_cache=True)
            except BraveBlocked as exc:
                print(f"[{self.slug}] PARADO en fichas: {exc}")
                self.last_listings_complete = False  # lote parcial: no expira nada
                break
            except httpx.HTTPError as exc:
                print(f"[{self.slug}] {path}: {exc}")
                self.last_listings_complete = False
                continue
            job = parse_detail(html, base + path, card["id"], self.slug, self.default_company, card) if html else None
            if job:
                if self.use_default_company:
                    job.company = self.default_company
                jobs.append(job)
        # Segunda pasada de dedupe con el título/ciudad ya normalizados de las fichas.
        seen: set[str] = set()
        out: list[JobPayload] = []
        for job in jobs:
            key = f"{norm(job.company)}|{norm(job.title)}|{norm(job.location_concelho or job.location_district)}"
            if key not in seen:
                seen.add(key)
                out.append(job)
        return disambiguate_titles(out)


class LmPolancoScraper(PandapeMxScraper):
    slug, name, tenant, default_company = "lm-polanco", "Laboratorio Médico Polanco (Pandapé)", "lmpolanco", "Laboratorio Médico Polanco"


class AxaKeraltyScraper(PandapeMxScraper):
    slug, name, tenant, default_company = "axa-keralty", "AXA Keralty (Pandapé)", "axa-keralty", "AXA Keralty"


class MedicaSurScraper(PandapeMxScraper):
    slug, name, tenant, default_company = "medica-sur", "Médica Sur (Pandapé)", "medicasur", "Médica Sur"


class _NewAccount(PandapeMxScraper):
    min_interval = 5.0
    use_default_company = True
    # Las cuentas nuevas (14/12): sin camilleros ni «coberturas» temporales (Consulmed: turnos sueltos en clientes).
    extra_exclude = re.compile(r"camiller|cobertura")


class HospitalesMacScraper(_NewAccount):
    slug, name, tenant, default_company = "hospitales-mac", "Hospitales MAC (Pandapé)", "hospitalesmac", "Hospitales MAC"


class ConsulmedScraper(_NewAccount):
    slug, name, tenant, default_company = "grupo-consulmed", "Grupo Consulmed (Pandapé)", "grupo-consulmed", "Grupo Consulmed"


class HospitalJoyaScraper(_NewAccount):
    slug, name, tenant, default_company = "hospital-joya", "Hospital Joya (Pandapé)", "grupomedicojoya", "Hospital Joya"


class LabsSantaMariaScraper(_NewAccount):
    slug, name, tenant, default_company = "laboratorios-santa-maria", "Laboratorios Santa María (Pandapé)", "laboratorios-santa-maria", "Laboratorios Santa María"


class BupaMxScraper(_NewAccount):
    slug, name, tenant, default_company = "bupa-mx", "Bupa México (Pandapé)", "bupa", "Bupa México"


class SantaCarmenScraper(_NewAccount):
    slug, name, tenant, default_company = "santa-carmen", "Médica Santa Carmen (Pandapé)", "santacarmen", "Médica Santa Carmen"


class HospitalEspanolVeracruzScraper(_NewAccount):
    slug, name, tenant, default_company = "hospital-espanol-veracruz", "Hospital Español de Veracruz (Pandapé)", "hospital-espanol-veracruz", "Hospital Español de Veracruz"


class HospitalSateliteScraper(_NewAccount):
    slug, name, tenant, default_company = "corporativo-hospital-satelite", "Hospital Satélite (Pandapé)", "corporativo-hospital-satelite", "Hospital Satélite"


# --- Farmacias Similares (SIMIREDI): SOLO PRUEBA, NO está en SCRAPERS (no corre en la recolha automática) -----------
# 1 371 anuncios (14/12/2026), casi todos no sanitarios (dispensadores, botargueros, vendedores, veterinaria...).
# Filtro estricto: solo médico/a, enfermería, fisioterapia, nutrición, odontología y químico farmacéutico/responsable
# sanitario (profesional con cédula). Se queda en DISABLED_SCRAPERS: `run.py --source farmacias-similares --dry-run`.
_SIMI_ALLOW = re.compile(
    r"\b(medic[oa]s?|doctor(?:a|es|as)?|dr|dra|enfermer[oa]s?|enfermeria|fisioterapeut\w*|fisioterapia|terapeuta fisic\w*"
    r"|nutriolog\w*|nutricionist\w*|odontolog\w*|dentista|cirujano dentista|quimic[oa] farmaceutic\w*|qfb|responsable sanitari\w*)\b"
)
_SIMI_DENY = re.compile(
    r"veterinari|visitador|promotor|representante|vendedor|botarg|dispensad|gerent|asesor|cajer|repartidor|mercadotecn|ventas|"
    r"auxiliar de farmacia|encargad|almacen|chofer|intendencia|limpieza|\bsimi\b|informacion medica"
)


def strict_clinical_title(title: str) -> bool:
    t = norm(title)
    return bool(_SIMI_ALLOW.search(t)) and not _SIMI_DENY.search(t)


class FarmaciasSimilaresScraper(_NewAccount):
    slug, name, tenant, default_company = "farmacias-similares", "Farmacias Similares (Pandapé)", "farmacias-similares", "Farmacias Similares"
    title_filter = staticmethod(strict_clinical_title)


NEW_ACCOUNTS = (HospitalesMacScraper, ConsulmedScraper, HospitalJoyaScraper, LabsSantaMariaScraper, BupaMxScraper, SantaCarmenScraper,
                HospitalEspanolVeracruzScraper, HospitalSateliteScraper)
