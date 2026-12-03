"""Lazio: ASL Latina — «Concorsi» (Joomla, categoria por ano: /concorsi/<id>-<ano>), fonte nova 2026-12-03.

Lista HTML (``categorylist``): título, ligação e data de publicação em inglês («25 November 2026»), 10 por página
(``?start=10``). O feed RSS da categoria vem vazio, por isso lê-se o HTML. robots.txt: só pastas técnicas do Joomla
proibidas (/administrator/, /cache/...). Sem prazo na lista: aplica-se a regra comum «sem prazo só se publicado há
<= 45 dias» (``_it_regional.NO_DEADLINE_MAX_AGE_DAYS``). Avvisi interni, convocazioni, esiti e manifestazioni de
interesse reservadas a quem já está «in servizio» ficam fora. Muitas vezes a maior parte de uma página é interna.
A ASL Roma 4 (mesma família Joomla) responde 403 ao nosso servidor e Rieti/Roma 6 não respondem: ficam de fora.
"""
from __future__ import annotations

import re
from datetime import date, datetime, timedelta, timezone
from urllib.parse import urljoin

from common.http import HttpClient

from . import _it_pub as P
from ._it_regional import Item, RegionalScraper, Source, collect, get_retry, text_of

BASE = "https://www.ausl.latina.it"
INDEX = BASE + "/concorsi"
MAX_PAGES = 4
MAX_AGE_DAYS = 120

SRC = Source(
    slug="asl-latina",
    label="ASL Latina - Concorsi",
    owner="Azienda Sanitaria Locale Latina",
    owner_short="ASL Latina",
    region="Lazio",
    city="Latina",
    portal="ASL Latina, Concorsi",
)

_CACHE: dict = {}
_MONTHS = {m: i + 1 for i, m in enumerate(
    ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"])}
_ROW_RE = re.compile(
    r'<a href="(/concorsi/\d+-\d{4}/[^"]+)"[^>]*>(.*?)</a>\s*</td>\s*<td headers="categorylist_header_date"[^>]*>(.*?)</td>', re.S)
# Manifestazioni di interesse / team riservati al personale già in servizio presso l'ASL.
_IN_SERVICE_RE = re.compile(r"\bin servizio presso\b|riservat\w* al personale|\bdipendenti (?:a tempo|dell)|\bgià in servizio\b", re.I)


def parse_date(text: str) -> date | None:
    parts = text_of(text).lower().split()
    if len(parts) != 3 or parts[1] not in _MONTHS:
        return None
    try:
        return date(int(parts[2]), _MONTHS[parts[1]], int(parts[0]))
    except ValueError:
        return None


def year_category(index_html: str, year: int) -> str | None:
    m = re.search(r'href="(/concorsi/\d+-%d)"' % year, index_html)
    return m.group(1) if m else None


def parse_page(html: str) -> list[Item]:
    items: list[Item] = []
    for href, title, raw_date in _ROW_RE.findall(html):
        title = text_of(title)
        if not title or _IN_SERVICE_RE.search(title):
            continue
        ident = re.search(r"/(\d+)-[^/]*$", href)
        items.append(Item(ident=ident.group(1) if ident else href, title=title, url=urljoin(BASE, href), deadline=None, published=parse_date(raw_date)))
    return items


def list_items(client: HttpClient, now: datetime) -> list[Item]:
    index = get_retry(client, INDEX)
    horizon = (now - timedelta(days=MAX_AGE_DAYS)).date()
    items: list[Item] = []
    for year in (now.year, now.year - 1):
        cat = year_category(index, year)
        if not cat:
            continue
        for page in range(MAX_PAGES):
            html = get_retry(client, urljoin(BASE, cat) + (f"?start={page * 10}" if page else ""))
            rows = parse_page(html)
            if page == 0 and year == now.year and not rows and "categorylist_header_date" not in html:
                raise RuntimeError("asl-latina: tabela da categoria não reconhecida (estrutura mudou?)")
            items.extend(rows)
            if not rows or min((i.published for i in rows if i.published), default=horizon) < horizon:
                break
    return [i for i in items if i.published is None or i.published >= horizon]


def collect_calls(client: HttpClient, now: datetime | None = None, stats: dict | None = None, with_detail: bool = True) -> list[P.Call]:
    return collect(SRC, _CACHE, list_items, None, client, now, stats, with_detail)


def priority_keys(client: HttpClient, now: datetime | None = None) -> list:
    return [c.key for c in collect_calls(client, now=now, with_detail=False)]


class AslLatinaScraper(RegionalScraper):
    slug = SRC.slug
    name = SRC.label
    module = __import__(__name__, fromlist=["x"])
