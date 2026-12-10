from __future__ import annotations

import re
from html import unescape

from common.browser import BrowserSession
from common.models import BaseScraper, JobPayload
from common.normalize import guess_profession, html_to_text
from common.pdf_text import pdf_to_text
from common.title import shorten_job_title

BASE = "https://ipoporto.pt"
LIST_URL = f"{BASE}/nos-ipo/emprego-e-carreira/"

# O anúncio completo está no PDF anexo (edital / aviso / anúncio); as atas,
# listas de candidatos e formulários não servem como descrição.
AD_PDF_RE = re.compile(r"edital|aviso|an(u|%c3%ba|ú)ncio|oferta|recrutamento", re.I)
SKIP_PDF_RE = re.compile(r"(^|[-_/])(ata|ld|lp|lista|formul|consent|homolog|minuta)", re.I)

CLOSED_RE = re.compile(
    r"homologa[cç][aã]o|lista (unit[aá]ria|de ordena)|"
    r"cessa[cç][aã]o|sem efeito|encerrado|prazo.*termin",
    re.I,
)


class IpoPortoScraper(BaseScraper):
    slug = "ipo_porto"
    name = "IPO Porto (emprego)"

    def fetch(self) -> list[JobPayload]:
        # O IPO Porto serve um desafio anti-bot em JavaScript (wsidchk): só um
        # browser real o resolve. Usamos o Chrome via Playwright (ver
        # common.browser). Os cookies do desafio ficam na sessão, por isso as
        # páginas de detalhe carregam logo depois da listagem.
        with BrowserSession(min_interval=1.2) as browser:
            items = self._list(browser)
            jobs: list[JobPayload] = []
            for item in items:
                try:
                    job = self._detail(browser, item)
                except Exception:
                    continue
                if job:
                    jobs.append(job)
            return jobs

    def _list(self, browser: BrowserSession) -> list[dict]:
        browser.open(LIST_URL, wait_selector='a[href*="/emprego/"]')
        by_url: dict[str, dict] = {}
        for anchor in browser.anchors('a[href*="/emprego/"]'):
            href = (anchor.get("href") or "").split("#")[0].split("?")[0]
            title = re.sub(r"\s+", " ", unescape(anchor.get("text") or "")).strip()
            if not href.startswith(f"{BASE}/emprego/"):
                continue
            if not title or href.rstrip("/") == f"{BASE}/emprego":
                continue
            by_url.setdefault(href, {"title": title, "url": href})
        return list(by_url.values())

    def _detail(self, browser: BrowserSession, item: dict) -> JobPayload | None:
        html = browser.get_text(item["url"], wait_selector="h1")
        title = _page_title(html) or item["title"]
        if CLOSED_RE.search(title):
            return None
        body = _extract_body(html)
        if CLOSED_RE.search(body[:500]):
            return None
        # A página só tem o título; o anúncio completo vem do PDF. Sem ele a
        # descrição fica vazia e o CMS guarda a vaga para revisão em vez de a
        # publicar só com o título.
        ad_text = _ad_pdf_text(browser, html)
        description = ad_text if len(ad_text) > max(len(body), 200) else (body if len(body) > len(title) + 80 else "")
        # Sem texto (PDF digitalizado ou em falta): nunca publicar só o título.
        # Motivo próprio (não o «Aguarda o anúncio completo» do Net-Empregos),
        # para que uma vaga já publicada também saia.
        hold = not description

        source_id = item["url"].rstrip("/").rsplit("/", 1)[-1]
        published = _published_at(html)

        return JobPayload(
            title=_clean_title(title),
            company="IPO Porto",
            location_district="Porto",
            location_concelho="Porto",
            profession=guess_profession(title, description[:240]),
            specialty=None,
            sector="publico",
            contract_type="Contrato",
            description=description or title,
            requirements=None,
            salary=None,
            application_url=item["url"],
            source=self.slug,
            source_id=source_id,
            published_at=published,
            status="pending_review" if hold else "published",
            review_reason="IPO Porto: anúncio só em PDF digitalizado, sem texto" if hold else None,
        )


def _ad_pdf_links(html: str) -> list[str]:
    links: list[str] = []
    for href in re.findall(r'href="([^"]+\.pdf)"', html, re.I):
        href = unescape(href)
        if href.startswith("/"):
            href = BASE + href
        name = href.rsplit("/", 1)[-1]
        if AD_PDF_RE.search(name) and not SKIP_PDF_RE.search(name) and href not in links:
            links.append(href)
    return links


def _ad_pdf_text(browser: BrowserSession, html: str) -> str:
    for href in _ad_pdf_links(html)[:2]:
        text = pdf_to_text(browser.download(href) or b"")
        if len(text) >= 200:
            return text
    return ""


def _page_title(html: str) -> str:
    match = re.search(r"<h1[^>]*>(.*?)</h1>", html, re.I | re.S)
    if not match:
        return ""
    return re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", " ", match.group(1)))).strip()


def _extract_body(html: str) -> str:
    match = re.search(r"<article[^>]*>(.*?)</article>", html, re.I | re.S)
    if not match:
        match = re.search(
            r'class="[^"]*entry-content[^"]*"[^>]*>(.*?)</div>',
            html,
            re.I | re.S,
        )
    if not match:
        return ""
    return html_to_text(match.group(1))


def _clean_title(title: str) -> str:
    # "proc. 021/2026 CONTRATAÇÃO DE 20 ENFERMEIROS..."
    cleaned = re.sub(r"^proc\.?\s*\d+/\d+\s*", "", title, flags=re.I).strip()
    return shorten_job_title(cleaned) or cleaned


def _published_at(html: str) -> str | None:
    match = re.search(r'datetime="(\d{4}-\d{2}-\d{2})', html, re.I)
    if match:
        return f"{match.group(1)}T00:00:00+00:00"
    return None
