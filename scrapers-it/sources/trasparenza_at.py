"""Amministrazione Trasparente → «Bandi di concorso» (art. 19 D.Lgs. 33/2013): FVG e Sicilia (fonti nuove 2026-12-04).

Decisione dell'utente (04/12, «Saúde IT: avançar pela Amministrazione Trasparente»): i portali «concorsi» di queste
aziende hanno note legali che limitano il riuso commerciale, ma i bandi sono pubblicazione obbligatoria nella sezione
«Amministrazione Trasparente» e l'art. 7 del D.Lgs. 33/2013 li rende dati aperti riutilizzabili con citazione della
fonte e senza alterarne il contenuto (gli atti ufficiali della PA sono anche fuori dal diritto d'autore, art. 5
L. 633/1941). Quindi qui si legge SOLO l'elenco della sezione «Bandi di concorso» raggiunta dall'indice di
Amministrazione Trasparente di ogni ente e si pubblicano SOLO i fatti dell'atto:
  - titolo ufficiale invariato (``Source.verbatim_title``: nemmeno la capitalizzazione cambia nella descrizione);
  - ente, sede, data di pubblicazione, scadenza, tipologia, link all'atto ufficiale;
  - citazione visibile «Fonte: Amministrazione Trasparente — <ente>».
Nessun testo descrittivo delle pagine né dei PDF: la descrizione si genera da questi fatti (``_it_regional.build_call``
senza dettaglio). Solo bandi APERTI (scadenza futura); graduatorie, esiti, rettifiche, nomine e avvisi interni
restano fuori (filtri comuni di ``_it_regional.skip_reason``).

Enti e sezione (verificati dal server il 04/12):
  - ASUFC, ASFO, ASUGI, CRO Aviano (CMS Insiel): AT › «Bandi di concorso» = /it/concorsi/ con il filtro «Aperti»;
  - IRCCS Burlo Garofolo: AT › /content/bandi-concorso, tabella «Concorsi aperti» (robots vieta ``?page=``: 1 pagina);
  - ASP Agrigento e ASP Trapani (Maggioli OpenWeb): AT › registri.php?sezione=concorsi, righe «Bando Attivo»
    (robots vieta solo getDoc.php e /data; il dettaglio bando_trasparenza.php serve solo per il titolo intero quando
    l'elenco lo tronca con «[...]»). Per Trapani NON si usa il portale selezionieconcorsi (link «blackhole» e note
    che vietano la copia) né /servizi/bandi del sito principale (vietato dal robots);
  - ASP Caltanissetta (www.asp.cl.it, Drupal): AT › «Vai ai Bandi di Concorso» = /it/bandi-di-concorso (attivi);
  - ASP Palermo (WordPress): AT › «Avvisi Concorsi» per anno, tabella SCADENZA / DETTAGLI / ALLEGATI.
Fuori: Sicilia orientale (ASP Catania, Messina, Siracusa, Ragusa, Enna) non risponde al server.

Ritmo: >= 2 s tra richieste (stesso client per ente), timeout 60 s (ASUFC e CRO rispondono in 10–25 s).
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from html import unescape
from urllib.parse import urljoin

from common.http import HttpClient
from common.models import BaseScraper, JobPayload

from . import _it_pub as P
from ._it_regional import Item, Source, collect, get_retry, parse_dmy, text_of

MIN_INTERVAL = 2.0
TIMEOUT = 60.0
MAX_PAGES = 4
# Scadenze «di comodo» (2031, 2086…): oltre ~13 mesi la data non è una scadenza reale → senza scadenza (regola dei 45 giorni).
MAX_DEADLINE_AHEAD = timedelta(days=400)
AT_NOTE = "Atto pubblicato nella sezione «Amministrazione Trasparente › Bandi di concorso» (art. 19 D.Lgs. 33/2013); titolo ufficiale riportato senza modifiche."


def at_source(slug: str, owner: str, short: str, region: str, city: str) -> Source:
    return Source(
        slug=slug,
        label=f"{short} - Amministrazione Trasparente, Bandi di concorso",
        owner=owner,
        owner_short=short,
        region=region,
        city=city,
        portal=f"Amministrazione Trasparente — {owner} ({short})",
        verbatim_title=True,
    )


def _deadline(d: date | None, now: datetime) -> date | None:
    if d and P.start_of_day(d) - now > MAX_DEADLINE_AHEAD:
        return None
    return d


def _item(ident: str, title: str, url: str, deadline: date | None, published: date | None, section: str, now: datetime) -> Item:
    return Item(
        ident=ident,
        title=re.sub(r"\s+", " ", title).strip(),
        url=url,
        deadline=_deadline(deadline, now),
        published=published,
        section=section,
        extra=[AT_NOTE],
    )


# --- Insiel (ASUFC, ASFO, ASUGI, CRO) ---------------------------------------------------------------------------

INSIEL_OPEN_QUERY = (
    "?reloaded&facet_query_query=Concorso_Data_di_scadenza_it_dt%3A%5BNOW+TO+*%5D+and+-%28-Concorso_Data_fine_validita_it_dt"
    "%3A%5BNOW+TO+*%5D+and+Concorso_Data_fine_validita_it_dt%3A%5B*+TO+*%5D%29&sort=Data+di+pubblicazione+discendente"
)
_INSIEL_LINK_RE = re.compile(r"<a[^>]+href=['\"](/it/concorsi/[^'\"?#]+)['\"][^>]*>(.*?)</a>", re.S)


def parse_insiel(html: str, base: str, now: datetime) -> list[Item]:
    """Due modelli: cartelle «card» (ASUFC/ASFO/ASUGI) e «section.item» con nastro (CRO)."""
    items: list[Item] = []
    i = html.find('id="search-results"')
    seg = html[i:] if i >= 0 else html
    links = list(_INSIEL_LINK_RE.finditer(seg))
    for n, m in enumerate(links):
        href = m.group(1)
        if href.rstrip("/") == "/it/concorsi":
            continue
        url = urljoin(base, href)
        if any(x.url == url for x in items):
            continue
        # Blocco della voce: dal nastro/«pubblicazione» prima del titolo (CRO) fino al link seguente.
        start = links[n - 1].end() if n else max(0, m.start() - 1500)
        end = links[n + 1].start() if n + 1 < len(links) else m.end() + 1500
        before, after = text_of(seg[start:m.start()]), text_of(seg[m.end():end])
        block = f"{before} | {after}"
        pub = re.search(r"[Pp]ubblicazione:?\s+(\d{1,2}\s+\w+\s+\d{4})", block)
        scad = re.search(r"[Ss]cadenza:?\s+(\d{1,2}\s+\w+\s+\d{4})", block)
        badges = re.findall(r'<span class="badge[^"]*">(.*?)</span>', seg[m.end():end])
        ribbon = re.search(r'<div class="ribbon">(.*?)</div>', seg[start:m.start()], re.S)
        section = " | ".join(text_of(b) for b in badges) or (text_of(ribbon.group(1)) if ribbon else "")
        items.append(
            _item(
                ident=href.rstrip("/").rsplit("/", 1)[-1].removesuffix(".html"),
                title=text_of(m.group(2)),
                url=url,
                deadline=P.parse_it_date(scad.group(1)) if scad else None,
                published=P.parse_it_date(pub.group(1)) if pub else None,
                section=section,
                now=now,
            )
        )
    return items


def insiel_pages(html: str) -> list[str]:
    return sorted({unescape(h) for h in re.findall(r"href=['\"](/it/concorsi/\?[^'\"]*[?&]page=\d+[^'\"]*)['\"]", html)},
                  key=lambda h: int(re.search(r"page=(\d+)", h).group(1)))


def list_insiel(base: str):
    def run(client: HttpClient, now: datetime) -> list[Item]:
        first = get_retry(client, base + "/it/concorsi/" + INSIEL_OPEN_QUERY)
        if "search-results" not in first:
            raise RuntimeError(f"{base}: elenco «Bandi di concorso» non riconosciuto (struttura cambiata?)")
        items = parse_insiel(first, base, now)
        seen = {base + "/it/concorsi/" + INSIEL_OPEN_QUERY}
        for href in insiel_pages(first):
            url = urljoin(base, href.split("#", 1)[0])
            if re.search(r"page=1(?!\d)", url) or url in seen or len(seen) > MAX_PAGES:
                continue
            seen.add(url)
            items.extend(x for x in parse_insiel(get_retry(client, url), base, now) if x.url not in {i.url for i in items})
        # Bandi centralizzati ARCS (già fonte nostra) non si duplicano.
        return [i for i in items if "arcs.sanita.fvg.it" not in i.url]
    return run


# --- Burlo Garofolo (Drupal, tabella «Concorsi aperti») ----------------------------------------------------------

def parse_burlo(html: str, now: datetime) -> list[Item]:
    items: list[Item] = []
    for table in re.finditer(r"<table[^>]*>\s*<caption>(.*?)</caption>(.*?)</table>", html, re.S):
        section = text_of(table.group(1))
        for row in re.findall(r"<tr[^>]*>(.*?)</tr>", table.group(2), re.S):
            tds = re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)
            if len(tds) < 3:
                continue
            title_html = tds[1].split("<br", 1)[0].split("<ul", 1)[0]
            link = re.search(r'<a href="([^"]+\.pdf)"', tds[1])
            if not link:
                continue
            proto = re.search(r"N\.\s*(\d+)", text_of(tds[2]))
            items.append(
                _item(
                    ident=proto.group(1) if proto else link.group(1).rsplit("/", 1)[-1],
                    title=text_of(title_html),
                    url=link.group(1),
                    deadline=parse_dmy(text_of(tds[0])),
                    published=parse_dmy(text_of(tds[2])),
                    section=section,
                    now=now,
                )
            )
    return items


def list_burlo(client: HttpClient, now: datetime) -> list[Item]:
    html = get_retry(client, "https://www.burlo.trieste.it/content/bandi-concorso")
    if "Concorsi aperti" not in html:
        raise RuntimeError("burlo: tabella «Concorsi aperti» non trovata (struttura cambiata?)")
    return parse_burlo(html, now)


# --- Maggioli OpenWeb (ASP Agrigento, ASP Trapani) ---------------------------------------------------------------

def parse_openweb(html: str, base: str, now: datetime) -> list[Item]:
    """Solo righe «Bando Attivo». Titolo troncato («[...]») → il chiamante lo completa dal dettaglio."""
    items: list[Item] = []
    for row in re.findall(r"<tr class='paginated_element'>(.*?)</tr>", html, re.S):
        tds = re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)
        link = re.search(r"href='([^']*bando_trasparenza\.php\?[^']*id=(\d+)[^']*)'", row)
        if len(tds) < 5 or not link or "Bando Attivo" not in text_of(tds[1]):
            continue
        items.append(
            _item(
                ident=link.group(2),
                title=text_of(tds[2]),
                url=urljoin(base, unescape(link.group(1))),
                deadline=parse_dmy(text_of(tds[4])),
                published=parse_dmy(text_of(tds[3])),
                section="",
                now=now,
            )
        )
    return items


def openweb_full_title(html: str) -> str | None:
    m = re.search(r"<h4>\s*Oggetto:\s*(.*?)</h4>", html, re.S)
    return text_of(m.group(1)) if m else None


def list_openweb(base: str):
    url0 = base + "/openweb/pratiche/registri.php?sezione=concorsi"

    def run(client: HttpClient, now: datetime) -> list[Item]:
        first = get_retry(client, url0)
        if "table_delibere" not in first:
            raise RuntimeError(f"{base}: registro concorsi non riconosciuto (struttura cambiata?)")
        items = parse_openweb(first, base, now)
        pages = sorted({unescape(h) for h in re.findall(r'href="(/openweb/pratiche/registri\.php\?table_delibere\[page\]=(?:[2-9])[^"]*)"', first)})
        for href in pages[: MAX_PAGES - 1]:
            more = parse_openweb(get_retry(client, urljoin(base, href)), base, now)
            if not more:
                break
            items.extend(more)
        for it in items:
            if it.title.endswith("[...]"):
                full = openweb_full_title(get_retry(client, it.url))
                if full:
                    it.title = full
        return items
    return run


# --- ASP Caltanissetta (www.asp.cl.it, Drupal) --------------------------------------------------------------------

_CL_CARD_RE = re.compile(
    r'<span class="text">(.*?)</span></a><div class="card-body"><h5[^>]*><a href="(/it/bando/[^"]+)"><span>(.*?)</span></a></h5>'
    r'.*?Data di pubblicazione</p><p class="card-date-string">(.*?)</p>.*?Data di scadenza</p><p class="card-date-string">(.*?)</p>',
    re.S,
)
# Atti di altri enti ripubblicati («ASP MESSINA - AVVISO…»): non sono bandi di questa ASP.
_OTHER_ENTE_RE = re.compile(r"^\s*(?:ASP|AOU|ARNAS|AO|ASL)\s+(?!CALTANISSETTA)[A-Z]+\s*[-–—]", re.I)


def parse_caltanissetta(html: str, now: datetime) -> list[Item]:
    items: list[Item] = []
    for kind, href, title, pub, scad in _CL_CARD_RE.findall(html):
        title = text_of(title)
        if _OTHER_ENTE_RE.match(title):
            continue
        items.append(
            _item(
                ident=href.rsplit("/", 1)[-1][:80],
                title=title,
                url=urljoin("https://www.asp.cl.it", href),
                deadline=parse_dmy(scad),
                published=parse_dmy(pub),
                # «Bandi di Concorso» è l'etichetta generica della sezione: non dice il tipo (avviso/selezione/concorso).
                section="" if text_of(kind).lower() == "bandi di concorso" else text_of(kind),
                now=now,
            )
        )
    return items


def list_caltanissetta(client: HttpClient, now: datetime) -> list[Item]:
    base = "https://www.asp.cl.it/it/bandi-di-concorso"
    first = get_retry(client, base)
    if "Bandi di Concorso Attivi" not in first:
        raise RuntimeError("asp-caltanissetta: elenco «Bandi di Concorso Attivi» non trovato (struttura cambiata?)")
    items = parse_caltanissetta(first, now)
    html = first
    for page in range(1, MAX_PAGES):
        if f'href="?page={page}"' not in html:
            break
        html = get_retry(client, f"{base}?page={page}")
        more = parse_caltanissetta(html, now)
        if not more:
            break
        items.extend(more)
    return items


# --- ASP Palermo (WordPress, «Avvisi Concorsi» per anno) -----------------------------------------------------------

PALERMO_INDEX = "https://www.asppalermo.org/amm-trasparente/avvisi-concorsi-per-anno/"


def palermo_year_pages(index_html: str, years: list[int]) -> list[str]:
    out: list[str] = []
    for year in years:
        m = re.search(r'<a[^>]+href="([^"]+)"[^>]*>\s*%d\s*</a>' % year, index_html)
        if m:
            out.append(urljoin(PALERMO_INDEX, m.group(1)))
    return out


def parse_palermo(html: str, now: datetime) -> list[Item]:
    items: list[Item] = []
    cur: dict | None = None
    records: list[dict] = []
    for row in re.findall(r'<tr class="wpdt-cell-row[^"]*"[^>]*>(.*?)</tr>', html, re.S):
        tds = re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)
        if len(tds) < 2:
            continue
        label = text_of(tds[0]).upper()
        if label == "SCADENZA":
            cur = {"scad": text_of(tds[1])}
            records.append(cur)
        elif cur is not None and label == "DETTAGLI":
            cur["title"] = text_of(tds[1])
        elif cur is not None and label == "ALLEGATI":
            cur["links"] = [(text_of(t), u) for u, t in re.findall(r'<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', tds[1], re.S)]
    for rec in records:
        links = rec.get("links") or []
        if not rec.get("title") or not links:
            continue
        url = next((u for t, u in links if t.upper().startswith(("AVVISO", "BANDO"))), links[0][1])
        name = url.rsplit("/", 1)[-1]
        num = re.match(r"(\d+_\d{4})", name)
        items.append(
            _item(
                ident=num.group(1) if num else name[:80],
                title=rec["title"],
                url=url,
                deadline=parse_dmy(rec["scad"]),
                published=None,
                section="",
                now=now,
            )
        )
    return items


def list_palermo(client: HttpClient, now: datetime) -> list[Item]:
    index = get_retry(client, PALERMO_INDEX)
    years = [now.year] + ([now.year - 1] if now.month == 1 else [])
    pages = palermo_year_pages(index, years)
    if not pages:
        raise RuntimeError("asp-palermo: pagina «Concorsi anno» non trovata nell'indice di Amministrazione Trasparente")
    items: list[Item] = []
    for url in pages:
        html = get_retry(client, url)
        if "wpdtSimpleTable" not in html:
            raise RuntimeError("asp-palermo: tabella degli avvisi non riconosciuta (struttura cambiata?)")
        items.extend(parse_palermo(html, now))
    return items


# --- registro ----------------------------------------------------------------------------------------------------

FVG = "Friuli-Venezia Giulia"
SIC = "Sicilia"


@dataclass
class AtEntity:
    """Si comporta come un modulo regionale (SRC, _CACHE, collect_calls, priority_keys) per regional.MODULES."""

    SRC: Source
    list_fn: object

    def __post_init__(self) -> None:
        self._CACHE: dict = {}
        self.__name__ = f"{__name__}.{self.SRC.slug.replace('-', '_')}"  # como um módulo (regional.MODULES, testes)

    def collect_calls(self, client: HttpClient, now: datetime | None = None, stats: dict | None = None, with_detail: bool = True) -> list[P.Call]:
        return collect(self.SRC, self._CACHE, self.list_fn, None, client, now, stats, with_detail)

    def priority_keys(self, client: HttpClient | None = None, now: datetime | None = None) -> list:
        # Client proprio (>= 2 s, timeout lungo) anche quando chiamato da inPA/GU.
        own = HttpClient(timeout=TIMEOUT, min_interval=MIN_INTERVAL)
        try:
            return [c.key for c in self.collect_calls(own, now=now, with_detail=False)]
        finally:
            own.close()


ENTITIES: tuple[AtEntity, ...] = (
    AtEntity(at_source("at-asufc", "Azienda sanitaria universitaria Friuli Centrale", "ASUFC", FVG, "Udine"),
             list_insiel("https://asufc.sanita.fvg.it")),
    AtEntity(at_source("at-asfo", "Azienda sanitaria Friuli Occidentale", "ASFO", FVG, "Pordenone"),
             list_insiel("https://asfo.sanita.fvg.it")),
    AtEntity(at_source("at-asugi", "Azienda sanitaria universitaria Giuliano Isontina", "ASUGI", FVG, "Trieste"),
             list_insiel("https://asugi.sanita.fvg.it")),
    AtEntity(at_source("at-cro-aviano", "Centro di Riferimento Oncologico di Aviano IRCCS", "CRO Aviano", FVG, "Aviano"),
             list_insiel("https://www.cro.sanita.fvg.it")),
    AtEntity(at_source("at-burlo", "IRCCS materno infantile Burlo Garofolo", "Burlo Garofolo", FVG, "Trieste"), list_burlo),
    AtEntity(at_source("at-asp-agrigento", "Azienda Sanitaria Provinciale di Agrigento", "ASP Agrigento", SIC, "Agrigento"),
             list_openweb("https://trasparenza.aspag.it")),
    AtEntity(at_source("at-asp-trapani", "Azienda Sanitaria Provinciale di Trapani", "ASP Trapani", SIC, "Trapani"),
             list_openweb("https://servizi.asptrapani.it")),
    AtEntity(at_source("at-asp-caltanissetta", "Azienda Sanitaria Provinciale di Caltanissetta", "ASP Caltanissetta", SIC, "Caltanissetta"),
             list_caltanissetta),
    AtEntity(at_source("at-asp-palermo", "Azienda Sanitaria Provinciale di Palermo", "ASP Palermo", SIC, "Palermo"), list_palermo),
)


class AtScraper(BaseScraper):
    entity: AtEntity
    last_listings_complete = True

    def __init__(self) -> None:
        self.stats: dict = {}

    def fetch(self) -> list[JobPayload]:
        self.entity._CACHE.clear()
        client = HttpClient(timeout=TIMEOUT, min_interval=MIN_INTERVAL)
        try:
            calls = self.entity.collect_calls(client, stats=self.stats)
        finally:
            client.close()
        jobs = P.dedupe_titles([c.job for c in calls])
        self.stats["published"] = len(jobs)
        self.last_listings_complete = not self.stats.get("errors")
        return jobs


def _make(entity: AtEntity) -> type[AtScraper]:
    return type(
        "At" + re.sub(r"\W", "", entity.SRC.owner_short.title()) + "Scraper",
        (AtScraper,),
        {"slug": entity.SRC.slug, "name": entity.SRC.label, "entity": entity},
    )


SCRAPER_CLASSES = tuple(_make(e) for e in ENTITIES)
