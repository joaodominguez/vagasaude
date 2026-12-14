"""AOU di Modena (Policlinico di Modena e Ospedale Civile di Baggiovara): www.aou.mo.it, CMS FlexCMP (Deda).

Non e' Plone (plone_er.py): le pagine «Bandi attivi» sono liste HTML per tipo di procedura, e il testo del bando sta nel PDF.
  https://www.aou.mo.it/flex/cm/pages/ServeBLOB.php/L/IT/IDPagina/<id>   (lista o scheda del bando)
Liste lette (robots.txt vuoto, nessun Crawl-delay; pausa >= 2 s tra le richieste, UA di common/http.py):
  4188 concorsi | 4196 avvisi (tempo determinato) | 4192 incarichi libero-professionali (contiene tutto l'archivio: si filtra per
  scadenza) | 4195 mobilita' | 4197 direttori di struttura complessa.
Non lette: borse di studio (4194) e selezioni interne (6780).

Il testo della scheda e' di una riga: la descrizione vera si prende dal PDF «Bando» (pdftotext, poppler). Se il PDF e' una
scansione senza testo (capita con gli incarichi) e la scheda non basta, il bando si scarta: mai pubblicato solo con il titolo.
"""
from __future__ import annotations

import html as htmllib
import re
import subprocess
from dataclasses import dataclass
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo

from common.http import HttpClient
from common.models import BaseScraper, JobPayload

from . import _it_pub as P
from .plone_er import is_health_call, _SKIP_SECTION_RE

ROME = ZoneInfo("Europe/Rome")
BASE = "https://www.aou.mo.it"
BLOB = BASE + "/flex/cm/pages/ServeBLOB.php/L/IT/IDPagina/{}"
ENTE = "Azienda Ospedaliero-Universitaria di Modena"
SHORT = "AOU Modena"
CITY = "Modena"
REGION = "Emilia-Romagna"
SLUG = "aou-modena"
LISTS = {4188: "concorso", 4196: "avviso", 4192: "incarico", 4195: "mobilita", 4197: "struttura"}
MIN_PDF_TEXT = 600     # sotto, il PDF e' una scansione o una copertina
MIN_BODY = 250         # descrizione finale minima, titolo escluso
MAX_PDF_BYTES = 8_000_000

_ITEM_RE = re.compile(
    r"<li>\s*<span class=\"Data\">(.*?)</span>\s*<h3><a href=['\"]([^'\"]+)['\"][^>]*>(.*?)</a></h3>", re.S
)
_ID_RE = re.compile(r"IDPagina/(\d+)")
_LEAD_RE = re.compile(r"(?i)^(concorso pubblico|avviso pubblico|avviso di selezione)[,]?\s*")
_TITLE_SCAD_RE = re.compile(r"(?i)scadenza\s*:?\s*(?:ore\s+[\d:.]+\s+del\s+)?(\d{1,2}\s+[a-zà]+\s+\d{4}|\d{1,2}/\d{1,2}/\d{4})")
_STAB_RE = re.compile(r"stabilizzazion", re.I)


@dataclass
class Entry:
    page_id: int
    kind_list: str
    title: str
    url: str
    published: date | None
    deadline: date | None
    deadline_in_title: bool = False


def clean(text: str) -> str:
    text = htmllib.unescape(re.sub(r"<[^>]+>", " ", text or "")).replace("\xa0", " ")
    return re.sub(r"\s+", " ", text).strip()


def parse_list(page: str, kind_list: str) -> list[Entry]:
    out: list[Entry] = []
    for dates, href, raw in _ITEM_RE.findall(page):
        m = _ID_RE.search(href)
        if not m:
            continue
        pub = re.search(r"Pubblicazione</strong>:\s*([^-<]+?)\s*(?:-|$)", dates)
        scad = re.search(r"Scadenza</strong>:\s*(.+)$", dates.strip())
        title = clean(re.sub(r"<br\s*/?>", " - ", raw))
        # Nel titolo c'e' spesso «SCADENZA: 13 GENNAIO 2025»: e' la data vera; quella dell'elenco puo' essere fittizia (31/12/2029).
        in_title = _TITLE_SCAD_RE.search(title)
        deadline = P.parse_it_date(in_title.group(1)) if in_title else None
        title = _TITLE_SCAD_RE.sub("", title) if in_title else title
        title = re.sub(r"(?:\s*-)+\s*$", "", re.sub(r"(?i)[\s-]*scadenza\s*:?.*$", "", title)).strip(" -")
        out.append(Entry(int(m.group(1)), kind_list, title, href, P.parse_it_date(pub.group(1)) if pub else None,
                         deadline or (P.parse_it_date(scad.group(1)) if scad else None), bool(deadline)))
    return out


def parse_detail(page: str) -> tuple[str, str | None]:
    """(testo della scheda, URL del PDF «Bando») dalla scheda del bando."""
    i, j = page.find("<!-- Begin BLOB"), page.find("<!-- End BLOB")
    block = page[i:j] if 0 <= i < j else page
    pdfs = [(htmllib.unescape(u), clean(label)) for u, label in
            re.findall(r"<a [^>]*href=\"([^\"]*ServeAttachment[^\"]*/E/pdf[^\"]*)\"[^>]*>(.*?)</a>", block, re.S)]
    main = next((u for u, label in pdfs if re.search(r"bando|avviso", label, re.I)), pdfs[0][0] if pdfs else None)
    body = re.sub(r"<h1[^>]*>.*?</h1>", " ", block, flags=re.S)
    body = re.sub(r"<div class='blob-element-download.*?</div>", " ", body, flags=re.S)
    return clean(body), main


def pdf_text(data: bytes) -> str:
    try:
        res = subprocess.run(["pdftotext", "-enc", "UTF-8", "-", "-"], input=data, capture_output=True, timeout=60)
    except (OSError, subprocess.SubprocessError):
        return ""
    text = res.stdout.decode("utf-8", "replace")
    paras = [re.sub(r"[ \t]+", " ", p.replace("\n", " ")).strip() for p in re.split(r"\n\s*\n", text.replace("\x0c", "\n\n"))]
    paras = [p for p in paras if p and not re.fullmatch(r"(pag(ina|\.)?\s*)?\d+(\s*(/|di)\s*\d+)?", p, re.I)]
    return "\n\n".join(paras)


def requirements_from(text: str) -> str | None:
    m = re.search(r"REQUISITI SPECIFICI\s*:?\s*(.*?)(?=\n\n(?:[A-ZÀ-Ü0-9’'’\.\- ,:/]{14,})\n\n|\Z)", text, re.S)
    if not m:
        m = re.search(r"(?:requisiti specifici|è richiesto il possesso)[^\n]*\n\n?(.*?)(?=\n\n[A-ZÀ-Ü’' ]{14,}\n\n|\Z)", text, re.S | re.I)
    if not m:
        return None
    req = re.sub(r"[ \t]*\n[ \t]*", "\n", m.group(1)).strip()
    return P.clip_description(req, 1500) if len(req) >= 40 else None


def skip_reason(e: Entry, today: date) -> str | None:
    if e.deadline and e.deadline < today:
        return "expired"
    if e.deadline and not e.deadline_in_title and (e.deadline - today).days > 400:
        return "far_deadline"  # data fittizia dell'elenco (31/12/2037) senza data vera nel titolo: non verificabile
    if _STAB_RE.search(e.title) or _SKIP_SECTION_RE.search(e.title):
        return "not_recruitment"
    if P.is_not_open_call(e.title) or P.is_not_job(e.title) or P.ACADEMIC_RE.search(e.title):
        return "not_open"
    if not is_health_call(e.title):
        return "non_health"
    return None


_INC_RE = re.compile(r"(?:laureat[oa]|diplomat[oa]|professionista|medico|dirigente)[^,.;]*?\bin\s+([^,.;]+?)(?:\s+con\s+specializzazione\s+in\s+([^,.;]+?))?\s+(?:presso|per|a supporto|nell|nel)\b", re.I)


def build_job(e: Entry, body: str, pdf: str, now: datetime) -> JobPayload | None:
    title = clean(e.title)
    if title.isupper():
        title = P.nice_case(title)
    kind = {"concorso": P.KIND_CONCORSO, "mobilita": P.KIND_MOBILITA, "incarico": P.KIND_INCARICO}.get(e.kind_list) or P.classify_kind(title)
    if e.kind_list == "avviso" and kind not in (P.KIND_MOBILITA, P.KIND_INCARICO):
        kind = P.KIND_TEMPO_DET
    if e.kind_list == "struttura":
        kind = P.KIND_CONCORSO
    posts = P.posts_from(title)
    profile = P.extract_profile(title)
    discipline = P.extract_discipline(title)
    if re.search(r"specializzand", title, re.I):
        profile = "Medici Specializzandi"
        sc = re.search(r"scuola di specializzazione (?:di|in)\s+(.+?)(?:\s[-–]\s|\s*$)", title, re.I)
        discipline = P.nice_case(sc.group(1)) if sc else None
    if kind == P.KIND_INCARICO and not profile:
        m = _INC_RE.search(title)
        if m:
            what = P.nice_case(m.group(1))
            profile = "Dirigente Medico" if re.search(r"medicina e chirurgia", what, re.I) else what
            discipline = P.nice_case(m.group(2)) if m.group(2) else discipline
    if kind == P.KIND_INCARICO and not discipline:
        sc = re.search(r"struttura complessa di\s+(.+?)(?:\s+(?:dell['’]\s*azienda|presso|aou)\b|$)", title, re.I)
        discipline = P.nice_case(sc.group(1)) if sc else None
    if profile:
        job_title = P.build_title(kind, profile, discipline, SHORT, posts)
    else:
        bare = P.nice_case(_LEAD_RE.sub("", title))
        job_title = P.fit_title(f"{kind}: {bare}", SHORT)
    profession = P.profession_for(profile, discipline, title, True)

    parts = [title, "", f"Ente: {ENTE} (Policlinico di Modena e Ospedale Civile di Baggiovara), {CITY}", f"Tipologia: {kind}"]
    if posts:
        parts.append(f"Posti: {posts}")
    if profile:
        parts.append(f"Profilo: {profile}" + (f", disciplina {discipline}" if discipline else ""))
    if e.published:
        parts.append(f"Data di pubblicazione: {P.fmt_date(e.published)}")
    parts.append(f"Scadenza per la presentazione delle domande: {P.fmt_date(e.deadline)}" if e.deadline
                 else "Scadenza: non indicata sul sito dell'ente.")
    extra = pdf if len(pdf) >= MIN_PDF_TEXT else clean(body.replace(title, " ")).strip(" .-")
    if extra:
        parts.extend(["", "Dal bando ufficiale:", extra])
    parts.extend(["", f"Bando integrale e domanda online sul sito dell'ente: {e.url}", f"Fonte: {ENTE} — bandi di concorso e avvisi."])
    description = P.clip_description("\n".join(parts))
    if len(extra) < MIN_BODY:
        return None

    low = f"{title} {pdf[:600]}".lower()
    contract = None
    if kind == P.KIND_INCARICO:
        contract = "Libero professionale"
    elif kind == P.KIND_CONCORSO and not re.search(r"(?<!in)determinat", low):
        contract = "Tempo indeterminato"
    elif kind == P.KIND_TEMPO_DET or re.search(r"tempo determinato|temporane", low):
        contract = "Tempo determinato"
    pub_dt = P.start_of_day(e.published) if e.published else None
    return JobPayload(
        title=job_title, company=ENTE, location_district=REGION, location_concelho=CITY, profession=profession,
        specialty=discipline, sector="pubblico", contract_type=contract, description=description,
        requirements=requirements_from(pdf) if pdf else None, salary=None, application_url=e.url, source=SLUG,
        source_id=f"{SLUG}-{e.page_id}", published_at=pub_dt.isoformat() if pub_dt else None,
        expires_at=P.end_of_day(e.deadline).isoformat() if e.deadline else None,
    )


def get_bytes(client: HttpClient, url: str) -> bytes:
    client._throttle()
    r = client.client.get(url)
    r.raise_for_status()
    if len(r.content) > MAX_PDF_BYTES:
        return b""
    return r.content


class AouModenaScraper(BaseScraper):
    slug = SLUG
    name = "AOU Modena — Bandi di concorso e avvisi"
    last_listings_complete = True

    def __init__(self) -> None:
        self.stats: dict = {}

    def collect(self, client: HttpClient, today: date | None = None, now: datetime | None = None) -> list[JobPayload]:
        now = now or datetime.now(timezone.utc)
        today = today or now.astimezone(ROME).date()
        stats = self.stats
        entries: dict[int, Entry] = {}
        for pid, kind in LISTS.items():
            try:
                page = client.get_text(BLOB.format(pid))
            except Exception:  # noqa: BLE001
                stats["list_errors"] = stats.get("list_errors", 0) + 1
                continue
            got = parse_list(page, kind)
            if not got and "viewTitolo" not in page:
                stats["list_errors"] = stats.get("list_errors", 0) + 1  # pagina cambiata
            stats["listed"] = stats.get("listed", 0) + len(got)
            for en in got:
                entries.setdefault(en.page_id, en)
        jobs: list[JobPayload] = []
        for en in entries.values():
            reason = skip_reason(en, today)
            if reason:
                stats[reason] = stats.get(reason, 0) + 1
                continue
            try:
                body, pdf_url = parse_detail(client.get_text(en.url))
                pdf = pdf_text(get_bytes(client, pdf_url)) if pdf_url else ""
            except Exception:  # noqa: BLE001
                stats["errors"] = stats.get("errors", 0) + 1
                continue
            job = build_job(en, body, pdf, now)
            if job is None:
                stats["thin"] = stats.get("thin", 0) + 1
                continue
            jobs.append(job)
        return P.dedupe_titles(jobs)

    def fetch(self) -> list[JobPayload]:
        client = HttpClient(min_interval=2.0)
        try:
            jobs = self.collect(client)
        finally:
            client.close()
        self.stats["published"] = len(jobs)
        self.last_listings_complete = not self.stats.get("list_errors") and not self.stats.get("errors")
        return jobs
