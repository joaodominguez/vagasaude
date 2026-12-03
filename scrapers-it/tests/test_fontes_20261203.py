"""Fontes novas 2026-12-03: cooperative su Intervieweb pubblico e ASL Latina."""
from datetime import date, datetime, timezone

from sources import asl_latina as L
from sources._intervieweb import classify_row
from sources.coop_intervieweb import CadiaiScraper, CoopseliosScraper, SacraFamigliaScraper

NOW = datetime(2026, 12, 3, 12, 0, tzinfo=timezone.utc)


def test_coop_classifica_oss_asa_e_scarta_nido():
    assert classify_row({"title": "OSS/ASA - Settimo Milanese (MI)"}) == "OSS"
    assert classify_row({"title": "ASA RSA | Pinarolo Po (Pv)"}) == "OSS"
    assert classify_row({"title": "Educatore / Educatrice nido - Bologna e provincia (BO)"}) is None
    assert classify_row({"title": "Educatore/trice di sostegno (sostituzioni) integrazione scolastica"}) is None
    assert classify_row({"title": "Addetto/a alle pulizie RSA"}) is None


def test_coop_host_dei_clienti_zinrec():
    assert SacraFamigliaScraper.job_prefix == "https://zinrec.intervieweb.it/sacrafamiglia"
    assert CadiaiScraper.job_prefix == "https://zinrec.intervieweb.it/cadiai"
    assert not getattr(CoopseliosScraper, "job_prefix", "")


ROW = (
    '<td headers="categorylist_header_title" class="list-title"> <a href="/concorsi/289-2026/10822-avviso-per-la-formazione">'
    " Avviso per la formazione della graduatoria aziendale di Pediatria di Libera Scelta anno 2027 </a> </td>"
    ' <td headers="categorylist_header_date" class="list-date small"> 25 November 2026 </td>'
    '<td headers="categorylist_header_title" class="list-title"> <a href="/concorsi/289-2026/10843-manifestazione">'
    " MANIFESTAZIONE DI INTERESSE RIVOLTA A INFERMIERI IN SERVIZIO PRESSO IL DEA </a> </td>"
    ' <td headers="categorylist_header_date" class="list-date small"> 27 November 2026 </td>'
)


def test_latina_lista_e_filtro_in_servizio():
    items = L.parse_page(ROW)
    assert len(items) == 1  # a manifestazione «in servizio presso» fica fora
    assert items[0].ident == "10822"
    assert items[0].published == date(2026, 11, 25)
    assert items[0].url == "https://www.ausl.latina.it/concorsi/289-2026/10822-avviso-per-la-formazione"


def test_latina_categoria_do_ano():
    index = '<a href="/concorsi/289-2026">2026</a><a href="/concorsi/264-2025">2025</a>'
    assert L.year_category(index, 2026) == "/concorsi/289-2026"
    assert L.year_category(index, 2024) is None
    assert L.parse_date("01 December 2026") == date(2026, 12, 1)
