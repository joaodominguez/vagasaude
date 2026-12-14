from __future__ import annotations

import re
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from common.normalize import guess_profession, html_to_text
from common.title import shorten_job_title

# Sites SNS WordPress (template snsch-contests) — acessíveis a partir do VPS.
MAX_PAGES = 8
SKIP_RE = re.compile(
    r"central\s+telef|telefonista|jardim|limpeza\b|motorista|"
    r"administrador(?:es)?\s+hospitalares",
    re.I,
)
CLINICAL_RE = re.compile(
    r"enferm|m[eé]dic|farmac|fisioterap|terapeuta|radiolog|nutric|"
    r"psicolog|t[eé]cnic|auxiliar\s+de\s+sa[uú]de|assistente\s+operacional|"
    r"diagn[oó]stico|terap[eê]utica|sa[uú]de",
    re.I,
)
BEP_RE = re.compile(r"OE\d{6}/\d+|CodOferta=(\d+)", re.I)


class _UlsWpBase(BaseScraper):
    company: str
    district: str
    list_url: str

    def fetch(self) -> list[JobPayload]:
        client = HttpClient(timeout=45.0, min_interval=0.45)
        client.client.headers.update(
            {
                "User-Agent": (
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/124.0.0.0 Safari/537.36"
                ),
                "Accept-Language": "pt-PT,pt;q=0.9",
            }
        )
        try:
            jobs: list[JobPayload] = []
            seen: set[str] = set()
            for page in range(1, MAX_PAGES + 1):
                url = self._page_url(page)
                try:
                    html = client.get_text(url)
                except Exception:  # noqa: BLE001
                    break
                batch = _parse_tenders(html, self)
                if not batch:
                    break
                for job in batch:
                    if job.source_id in seen:
                        continue
                    seen.add(job.source_id)
                    jobs.append(job)
                if len(batch) < 5:
                    break
            return jobs
        finally:
            client.close()

    def _page_url(self, page: int) -> str:
        base = self.list_url.rstrip("/") + "/"
        if page <= 1:
            return f"{base}?status=active"
        return f"{base}page/{page}/?status=active"


def _parse_tenders(html: str, scraper: _UlsWpBase) -> list[JobPayload]:
    soup = BeautifulSoup(html, "lxml")
    jobs: list[JobPayload] = []
    for art in soup.select("article.tender-item"):
        badge = art.select_one(".tender-status-badge")
        status = badge.get_text(" ", strip=True).lower() if badge else ""
        if badge and "open" not in (badge.get("class") or []) and "curso" not in status:
            continue
        link_el = art.select_one("h2.tender-title a") or art.select_one("a[href]")
        if not link_el:
            continue
        title = link_el.get_text(" ", strip=True)
        href = urljoin(scraper.list_url, link_el.get("href") or "")
        if not title or not href:
            continue
        if SKIP_RE.search(title):
            continue
        if not CLINICAL_RE.search(title):
            continue
        excerpt = ""
        ex = art.select_one(".tender-excerpt")
        if ex:
            excerpt = html_to_text(str(ex))
        source_id = None
        m = BEP_RE.search(excerpt) or BEP_RE.search(href)
        if m:
            source_id = m.group(0) if m.lastindex is None else (m.group(1) or m.group(0))
        if not source_id:
            source_id = href.rstrip("/").rsplit("/", 1)[-1]
        desc = excerpt or title
        short_title = shorten_job_title(title)
        jobs.append(
            JobPayload(
                title=short_title,
                company=scraper.company,
                location_district=scraper.district,
                location_concelho=scraper.district,
                profession=guess_profession(short_title, excerpt[:240]),
                specialty=None,
                sector="publico",
                contract_type="Contrato",
                description=desc[:5000],
                requirements=None,
                salary=None,
                application_url=href,
                source=scraper.slug,
                source_id=str(source_id),
                published_at=None,
            )
        )
    return jobs


class UlsSaoJoseScraper(_UlsWpBase):
    slug = "uls_sao_jose"
    name = "ULS São José"
    company = "ULS São José, EPE"
    district = "Lisboa"
    list_url = "https://www.ulssjose.min-saude.pt/concursos-de-admissao-de-pessoal/"


class UlsCoimbraScraper(_UlsWpBase):
    slug = "uls_coimbra"
    name = "ULS Coimbra"
    company = "ULS de Coimbra, EPE"
    district = "Coimbra"
    list_url = "https://www.ulscoimbra.min-saude.pt/concursos/"


# --- ULS com o mesmo template, mas com filtro estrito (14/12/2026) -------------------------------
# Nestes sites o badge «Em Curso» (classe `open`) fica ligado durante todo o procedimento, até anos
# depois do fim das candidaturas (ex.: ULS Viseu tem avisos de 2022 com atas ainda «Em Curso»). Por isso
# só se aceita um aviso quando há prova de que as candidaturas estão abertas:
#   1. prazo explícito (meta «Fecho de Candidaturas» ou «até às 23:59 do dia D de <mês> de AAAA») >= hoje; ou
#   2. sem prazo, o detalhe foi publicado há <= STRICT_MAX_AGE_DAYS dias (como no IPO Porto) e o excerto não tem atas.
# A descrição vem da página de detalhe (texto do aviso), não só do excerto da lista.
STRICT_MAX_AGE_DAYS = 30
STRICT_SKIP_RE = re.compile(
    r"manifesta[cç](?:[aã]o|[oõ]es)\s+de\s+interesse|agendamento|entrevista|resultados|admitidos|exclu[ií]dos|"
    r"divulga[cç][aã]o|diretor[a]?\b|diretor/a|coordenador|"
    r"hoteleir|assistentes?\s+t[eé]cnic|t[eé]cnicos?\s+superior(?:es)?\s*[-–(]?\s*(?:servi[cç]o|gest|jur|inform|comunic|recursos)|"
    r"lista\s+(?:de\s+)?(?:classifica|ordena|candidatos)|homologa|anula[cç][aã]o|nota\s+informativa",
    re.I,
)
STRICT_CLINICAL_RE = re.compile(
    r"enferm|m[eé]dic|farm[aá]c|fisioterap|terap(?:ia|euta|[eê]utica)|radiolog|nutri[cç]|psic[oó]log|diagn[oó]stico|"
    r"\btsdt\b|assistente\s+graduado|assistente\s+hospitalar|carreira\s+m[eé]dica|medicina|cirurgia|anestesi|pediatr|"
    r"psiquiatr|ginecolog|obstetr|ortop|oftalmolog|cardiolog|neurolog|urolog|dermatolog|oncolog|patolog|hematolog|"
    r"pneumolog|gastroenterolog|nefrolog|endocrinolog|reumatolog|estomatolog|otorrino|podolog|ort[oó]pti|audiolog|"
    r"diet[eé]t|higiene\s+oral|sa[uú]de\s+(?:ambiental|p[uú]blica|oral|comunit)|an[aá]lises\s+cl|neurofisiolog|"
    r"cardiopneumolog|terapia\s+da\s+fala|optometr|pr[oó]tes",
    re.I,
)
REF_PREFIX_RE = re.compile(r"^Ref\.?\s*ª?\s*(?:n\.?\s*[ºo°]?\s*)?[\w./-]{1,15}\s*[–-]\s*", re.I)
RESERVA_PREFIX_RE = re.compile(r"^(?:reserva|bolsa)\s+de\s+recrutamento\s*[–-]?\s*", re.I)
ATA_RE = re.compile(r"\bata\s*n\.?\s*[ºo°]?\s*\d", re.I)
_PT_MONTHS = {
    "janeiro": 1, "fevereiro": 2, "março": 3, "marco": 3, "abril": 4, "maio": 5, "junho": 6,
    "julho": 7, "agosto": 8, "setembro": 9, "outubro": 10, "novembro": 11, "dezembro": 12,
}
DEADLINE_TEXT_RE = re.compile(
    r"at[eé]\s+(?:às|as|ao)?\s*(?:\d{1,2}[:h]\d{2}\s*(?:horas?)?\s*)?(?:do\s+)?dia\s+(\d{1,2})\s+de\s+([a-zç]+)\s+de\s+(\d{4})",
    re.I,
)
DEADLINE_NUM_RE = re.compile(r"fecho\s+de\s+candidaturas\s*:?\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4})", re.I)
PUBLISHED_RE = re.compile(r"Publicado:\s*(\d{1,2})\s+de\s+([A-Za-zç]+)\s+de\s+(\d{4})", re.I)
DETAIL_NOISE_RE = re.compile(r"\b(?:Ouvir|Partilhar:?|Partihar:?|X\s+Mostrar\s+Mais|Mostrar\s+Mais|Voltar)(?=\s|$)")


def _date_or_none(day: str, month: str, year: str):
    import datetime as _dt

    try:
        m = int(month) if month.isdigit() else _PT_MONTHS.get(month.lower())
        return _dt.date(int(year), int(m), int(day)) if m else None
    except (TypeError, ValueError):
        return None


def _deadline(text: str):
    m = DEADLINE_NUM_RE.search(text)
    if m:
        return _date_or_none(*m.groups())
    m = DEADLINE_TEXT_RE.search(text)
    if m:
        return _date_or_none(*m.groups())
    return None


class _UlsWpStrictBase(_UlsWpBase):
    """Template snsch-contests com paginação por query (`pg`/`paged`) e filtro de candidaturas abertas."""

    page_param = "pg"
    status_filter = True

    def _page_url(self, page: int) -> str:
        params = ["status=active"] if self.status_filter else []
        if page > 1:
            params.append(f"{self.page_param}={page}")
        return self.list_url + ("?" + "&".join(params) if params else "")

    def fetch(self) -> list[JobPayload]:
        import datetime as _dt

        today = _dt.date.today()
        client = HttpClient(timeout=45.0, min_interval=1.0)
        client.client.headers.update(
            {
                "User-Agent": (
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/124.0.0.0 Safari/537.36"
                ),
                "Accept-Language": "pt-PT,pt;q=0.9",
            }
        )
        try:
            jobs: list[JobPayload] = []
            seen: set[str] = set()
            stale_pages = 0
            for page in range(1, MAX_PAGES + 1):
                try:
                    html = client.get_text(self._page_url(page))
                except Exception:  # noqa: BLE001
                    break
                soup = BeautifulSoup(html, "lxml")
                items = soup.select("article.tender-item")
                if not items:
                    break
                recent_on_page = 0
                for art in items:
                    job, recent = self._strict_item(art, client, today)
                    recent_on_page += recent
                    if job and job.source_id not in seen:
                        seen.add(job.source_id)
                        jobs.append(job)
                # Listas por data decrescente: duas páginas seguidas sem nada recente => o resto é antigo.
                stale_pages = 0 if recent_on_page else stale_pages + 1
                if stale_pages >= 2 or len(items) < 5:
                    break
            return jobs
        finally:
            client.close()

    def _strict_item(self, art, client: HttpClient, today) -> tuple[JobPayload | None, int]:
        import datetime as _dt

        badge = art.select_one(".tender-status-badge")
        if badge is None or "open" not in (badge.get("class") or []):
            return None, 0
        link_el = art.select_one("h2.tender-title a")
        if not link_el:
            return None, 0
        title = link_el.get_text(" ", strip=True)
        href = urljoin(self.list_url, link_el.get("href") or "")
        if not title or not href:
            return None, 0
        card_text = " ".join(art.get_text(" ", strip=True).split())
        closing_el = art.select_one(".closing-date .meta-value")
        deadline = _deadline("Fecho de candidaturas: " + closing_el.get_text(" ", strip=True)) if closing_el else None
        deadline = deadline or _deadline(card_text)
        if deadline is not None and deadline < today:
            return None, 0
        recent = 1 if deadline is not None else 0
        if SKIP_RE.search(title) or STRICT_SKIP_RE.search(title) or not STRICT_CLINICAL_RE.search(title):
            return None, recent
        if deadline is None and ATA_RE.search(card_text):
            return None, 0
        try:
            detail_html = client.get_text(href)
        except Exception:  # noqa: BLE001
            return None, recent
        dsoup = BeautifulSoup(detail_html, "lxml")
        main = dsoup.select_one("main") or dsoup.body or dsoup
        for tag in main.select("header, footer, nav, script, style, form"):
            tag.decompose()
        detail_text = " ".join(main.get_text(" ", strip=True).split())
        published = None
        pm = PUBLISHED_RE.search(detail_text)
        if pm:
            published = _date_or_none(*pm.groups())
        if deadline is None:
            deadline = _deadline(detail_text)
            if deadline is not None and deadline < today:
                return None, 0
        if deadline is None:
            if published is None or (today - published).days > STRICT_MAX_AGE_DAYS:
                return None, 0
            if ATA_RE.search(detail_text):
                return None, 0
        recent = 1
        body = detail_text
        if body.startswith(title):
            body = body[len(title):]
        body = DETAIL_NOISE_RE.sub(" ", body.split("©", 1)[0])
        body = re.sub(r"Publicado:\s*\d{1,2}\s+de\s+\w+\s+de\s+\d{4}.*$", "", body).strip()
        body = " ".join(body.split())
        parts = [title + "."]
        if body:
            parts.append(body)
        if deadline is not None:
            parts.append(f"Prazo de candidatura: até {deadline.strftime('%d/%m/%Y')}.")
        parts.append(f"Entidade: {self.company}. Aviso de abertura e candidatura na página da ULS.")
        desc = "\n\n".join(parts)
        source_id = None
        m = BEP_RE.search(body) or BEP_RE.search(href)
        if m:
            source_id = m.group(0) if m.lastindex is None else (m.group(1) or m.group(0))
        if not source_id:
            source_id = href.rstrip("/").rsplit("/", 1)[-1][:180]
        clean_title = REF_PREFIX_RE.sub("", title).strip() or title
        short_title = shorten_job_title(clean_title)
        if len(short_title) < 25:  # ex.: «Podologia» x4 na ULS Tâmega e Sousa: manter o que distingue os avisos
            short_title = RESERVA_PREFIX_RE.sub("", clean_title).strip()[:140] or short_title
        return (
            JobPayload(
                title=short_title,
                company=self.company,
                location_district=self.district,
                location_concelho=self.district,
                profession=guess_profession(short_title, body[:240]),
                specialty=None,
                sector="publico",
                contract_type="Contrato",
                description=desc[:5000],
                requirements=None,
                salary=None,
                application_url=href,
                source=self.slug,
                source_id=str(source_id),
                published_at=published.isoformat() if published else None,
                expires_at=(
                    _dt.datetime.combine(deadline, _dt.time(23, 59)).isoformat() if deadline else None
                ),
            ),
            recent,
        )


class UlsPovoaVarzimScraper(_UlsWpStrictBase):
    slug = "uls_povoa_varzim"
    name = "ULS Póvoa de Varzim/Vila do Conde"
    company = "ULS da Póvoa de Varzim/Vila do Conde, EPE"
    district = "Porto"
    list_url = "https://www.ulspvvc.min-saude.pt/concursos/"


class UlsAveiroScraper(_UlsWpStrictBase):
    slug = "uls_aveiro"
    name = "ULS Região de Aveiro"
    company = "ULS da Região de Aveiro, EPE"
    district = "Aveiro"
    list_url = "https://www.ulsra.min-saude.pt/concursos/"


class UlsViseuScraper(_UlsWpStrictBase):
    slug = "uls_viseu"
    name = "ULS Viseu Dão-Lafões"
    company = "ULS Viseu Dão-Lafões, EPE"
    district = "Viseu"
    list_url = "https://www.ulsvdl.min-saude.pt/concursos/"


class UlsEntreDouroVougaScraper(_UlsWpStrictBase):
    slug = "uls_entre_douro_vouga"
    name = "ULS Entre Douro e Vouga"
    company = "ULS de Entre Douro e Vouga, EPE"
    district = "Aveiro"
    list_url = "https://www.ulsedv.min-saude.pt/recrutamento/"


class UlsTamegaSousaScraper(_UlsWpStrictBase):
    slug = "uls_tamega_sousa"
    name = "ULS Tâmega e Sousa"
    company = "ULS do Tâmega e Sousa, EPE"
    district = "Porto"
    list_url = "https://www.ulsts.min-saude.pt/recrutamento/"


class UlsMatosinhosScraper(_UlsWpStrictBase):
    slug = "uls_matosinhos"
    name = "ULS Matosinhos"
    company = "ULS de Matosinhos, EPE"
    district = "Porto"
    list_url = "https://www.ulsm.min-saude.pt/category/profissional/concursos/"
    page_param = "paged"
    status_filter = False


class UlsAltoMinhoScraper(_UlsWpStrictBase):
    slug = "uls_alto_minho"
    name = "ULS Alto Minho"
    company = "ULS do Alto Minho, EPE"
    district = "Viana do Castelo"
    list_url = "https://www.ulsam.min-saude.pt/category/profissional/concursos/"
    page_param = "paged"
    status_filter = False
