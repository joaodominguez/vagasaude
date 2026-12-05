"""Ninacare (ninacare.it): piattaforma di annunci socio-sanitari (Senex Srl, Bari).

Contatto della co-fondatrice (04/12/2026): Offerte Sanità mostra gli annunci come aggregatore e rimanda alla
scheda su ninacare.it per la candidatura (niente «apply connect»). Attivare solo con l'OK scritto di Ninacare.

* Elenco: https://ninacare.it/annunci-di-lavoro?page=N — pagina Inertia (Laravel) con i dati in
  ``<script data-page="app" type="application/json">``: ``props.jobs`` paginato (24 per pagina, ~27 pagine,
  ~640 annunci compresi i chiusi; ``is_active`` distingue gli aperti).
* Scheda: https://ninacare.it/annunci-di-lavoro/<slug_id> — ``props.job`` con descrizione HTML, struttura
  (``branch.headquarter.name``), indirizzo, contratto, retribuzione, alloggio, benefit.
* robots.txt: ``Disallow`` solo /en e /en/ (usiamo le pagine in italiano). 1 richiesta/s.
* Candidatura: sempre la scheda Ninacare. Gli annunci di agenzie (Randstad, Gi Group…) possono coincidere con
  altre fonti: il dedupe titolo+azienda+regione della app li gestisce.
"""
from __future__ import annotations

import json
import re

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from common.normalize import guess_contract, html_to_text

from . import _it_priv as P

BASE = "https://ninacare.it"
LIST_URL = f"{BASE}/annunci-di-lavoro"
MAX_PAGES = 60
MAX_DETAIL_FETCH = 400

_PAGE_RE = re.compile(r'<script[^>]*data-page="app"[^>]*>(.*?)</script>', re.S)

_CONTRACT = {
    "lavoro-a-tempo-indeterminato": "Tempo indeterminato",
    "lavoro-a-tempo-determinato": "Tempo determinato",
    "collaborazione-in-partita-iva": "Partita IVA",
    "partita-iva": "Partita IVA",
    "libera-professione": "Libera professione",
    "somministrazione": "Somministrazione",
    "apprendistato": "Apprendistato",
    "tirocinio": "Tirocinio",
    "collaborazione": "Collaborazione",
}
_SHIFT = {"tempo-pieno": "Tempo pieno", "part-time": "Part-time", "tempo-parziale": "Part-time"}
_TIMEFRAME = {"anno": "anno", "mese": "mese", "ora": "ora", "giorno": "giorno", "settimana": "settimana"}
_BENEFITS = {
    "company_accommodation": "alloggio aziendale",
    "company_canteen": "mensa aziendale",
    "training_courses": "corsi di formazione",
    "meal_vouchers": "buoni pasto",
    "company_car": "auto aziendale",
    "health_insurance": "assicurazione sanitaria",
    "welfare": "welfare aziendale",
    "flexible_hours": "orario flessibile",
}
_SUPPLEMENTS = {
    "bonus": "bonus",
    "holiday_bonus": "maggiorazione festivi",
    "night_bonus": "maggiorazione notturna",
    "extra": "straordinari retribuiti",
    "performance_bonus": "premio di produzione",
    "tredicesima": "tredicesima",
    "quattordicesima": "quattordicesima",
    "incentive_plan": "piano di incentivi",
}


def page_props(html: str) -> dict:
    m = _PAGE_RE.search(html or "")
    if not m:
        return {}
    try:
        return json.loads(m.group(1)).get("props") or {}
    except ValueError:
        return {}


def list_page(html: str) -> tuple[list[dict], int]:
    """(annunci della pagina, ultima pagina)."""
    jobs = page_props(html).get("jobs") or {}
    return list(jobs.get("data") or []), int(jobs.get("last_page") or 1)


def is_open(item: dict) -> bool:
    return bool(item.get("is_active", True)) and item.get("status") == "PUBLISHED" and not item.get("deleted_at")


def _money(value) -> str | None:
    try:
        amount = float(value)
    except (TypeError, ValueError):
        return None
    if amount <= 0:
        return None
    whole, cents = f"{amount:,.2f}".split(".")
    return f"{whole.replace(',', '.')},{cents} €"


def salary_text(job: dict) -> str | None:
    if job.get("salary_is_hidden"):
        return None
    unit = _TIMEFRAME.get(str(job.get("salary_timeframe") or "").lower())
    low, high = _money(job.get("salary_amount_min")), _money(job.get("salary_amount_max"))
    value = f"{low} – {high}" if low and high else (_money(job.get("salary_amount")) or low or high)
    if not value or not unit:
        return None
    return f"{value} lordi/{unit}"


def _labels(values, mapping: dict) -> list[str]:
    return [mapping[v] for v in (values or []) if v in mapping]


def summary_lines(job: dict) -> list[str]:
    """Dati strutturati della scheda Ninacare → righe brevi in testa alla descrizione."""
    lines: list[str] = []
    contract = ", ".join(_labels(job.get("contract"), _CONTRACT) + _labels(job.get("shifts"), _SHIFT))
    if contract:
        months = str(job.get("contract_duration") or "").strip()
        duration = f" ({months} mesi)" if months.isdigit() else (f" ({months})" if months else "")
        lines.append(f"Contratto: {contract}{duration}")
    if job.get("turns"):
        lines.append(f"Orario: {str(job['turns']).strip()}")
    salary = salary_text(job)
    if salary:
        lines.append(f"Retribuzione: {salary}")
    housing = str(job.get("accomodation") or "").upper()  # INCLUSO | TEMPORANEO | NON_INCLUSO
    if housing in ("INCLUSO", "TEMPORANEO"):
        period = f" ({job['accomodation_period']})" if job.get("accomodation_period") else ""
        lines.append(f"Alloggio incluso{period}")
    extras = _labels(job.get("benefits"), _BENEFITS) + _labels(job.get("supplements"), _SUPPLEMENTS)
    if any(line.startswith("Alloggio") for line in lines):
        extras = [e for e in extras if e != "alloggio aziendale"]
    if extras:
        lines.append("Benefit: " + ", ".join(dict.fromkeys(extras)))
    if job.get("education_details") or job.get("education"):
        lines.append(f"Titolo richiesto: {job.get('education_details') or str(job['education']).capitalize()}")
    return lines


def parse_job(job: dict, stats: dict | None = None) -> JobPayload | None:
    stats = stats if stats is not None else {}

    def skip(reason: str) -> None:
        stats[reason] = stats.get(reason, 0) + 1

    if not is_open(job):
        skip("closed")
        return None
    title = re.sub(r"\s+", " ", str(job.get("title") or "")).strip(" |-–")
    slug_id = job.get("slug_id") or ""
    if not title or not slug_id:
        skip("no_data")
        return None
    if P.is_talent_pool(title):
        skip("talent_pool")
        return None
    role = str(job.get("job_type_pretty") or "")
    profession = P.classify(f"{role} {title}") or P.classify(title)
    if profession is None:
        skip("not_clinical")
        return None
    address = job.get("address") or {}
    if not P.is_italy(address.get("country") or "IT"):
        skip("not_italy")
        return None
    city = P.tidy_city(address.get("city") or address.get("province"))
    district = P.region_label(city, address.get("region"))
    if district == "Italia":
        skip("no_region")
        return None
    branch = job.get("branch") or {}
    company = (
        (branch.get("headquarter") or {}).get("name") or job.get("company_name") or "Ninacare"
    ).strip()
    body = P.clean_text(html_to_text(job.get("description") or ""))
    if len(body) < P.MIN_BODY:
        skip("thin")
        return None
    head = summary_lines(job)
    description = "\n".join(head) + ("\n\n" if head else "") + body + "\n\nAnnuncio pubblicato su Ninacare."
    contract = next(iter(_labels(job.get("contract"), _CONTRACT)), None) or guess_contract(f"{title}\n{body[:800]}")
    return JobPayload(
        title=P.pretty_title(title),
        company=company,
        location_district=district,
        location_concelho=city,
        profession=profession,
        specialty=None,
        sector=P.SECTOR,
        contract_type=contract,
        description=description[: P.MAX_DESCRIPTION],
        requirements=None,
        salary=salary_text(job),
        application_url=f"{LIST_URL}/{slug_id}",
        source=NinacareScraper.slug,
        source_id=f"ninacare-{job.get('id') or slug_id}",
        published_at=P.iso_datetime(job.get("published_at") or job.get("created_at")),
    )


class NinacareScraper(BaseScraper):
    slug = "ninacare"
    name = "Ninacare - Annunci di lavoro"
    last_listings_complete = True

    def __init__(self) -> None:
        self.stats: dict = {}

    def fetch(self) -> list[JobPayload]:
        client = HttpClient(min_interval=1.0)
        jobs: list[JobPayload] = []
        complete = True
        try:
            items, last = list_page(client.get_text(LIST_URL))
            for page in range(2, min(last, MAX_PAGES) + 1):
                more, _ = list_page(client.get_text(f"{LIST_URL}?page={page}"))
                items.extend(more)
            complete = last <= MAX_PAGES
            self.stats["listed"] = len(items)
            open_items = [i for i in items if is_open(i)]
            self.stats["open"] = len(open_items)
            seen: set[str] = set()
            for n, item in enumerate(open_items):
                if n >= MAX_DETAIL_FETCH:
                    complete = False
                    break
                slug_id = item.get("slug_id")
                if not slug_id or slug_id in seen:
                    continue
                seen.add(slug_id)
                try:
                    job = page_props(client.get_text(f"{LIST_URL}/{slug_id}")).get("job") or {}
                except Exception:  # noqa: BLE001
                    self.stats["errors"] = self.stats.get("errors", 0) + 1
                    complete = False
                    continue
                payload = parse_job({**item, **job}, self.stats)
                if payload:
                    jobs.append(payload)
        finally:
            client.close()
        self.last_listings_complete = complete and self.stats.get("errors", 0) <= max(1, len(jobs) // 10)
        self.stats["published"] = len(jobs)
        return jobs
