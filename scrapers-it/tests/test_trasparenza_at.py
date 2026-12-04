from datetime import date, datetime, timezone
from pathlib import Path

from sources import regional
from sources import trasparenza_at as T
from sources._it_regional import build_call

FIX = Path(__file__).parent / "fixtures"
NOW = datetime(2026, 12, 4, 12, 0, tzinfo=timezone.utc)
SRC = {e.SRC.slug: e.SRC for e in T.ENTITIES}


def read(name):
    return (FIX / name).read_text(encoding="utf-8")


def calls(items, slug):
    return [c for c in (build_call(i, SRC[slug], NOW) for i in items) if c]


def test_registry_and_citation():
    assert len(T.SCRAPER_CLASSES) == 9 and all(e in regional.MODULES for e in T.ENTITIES)
    src = SRC["at-asfo"]
    assert src.verbatim_title and src.portal == "Amministrazione Trasparente — Azienda sanitaria Friuli Occidentale (ASFO)"


def test_insiel_cards_asfo():
    items = T.parse_insiel(read("at_insiel_asfo.html"), "https://asfo.sanita.fvg.it", NOW)
    assert len(items) == 10
    assert items[0].published == date(2026, 12, 1) and items[0].deadline == date(2026, 12, 15)
    assert items[0].url.startswith("https://asfo.sanita.fvg.it/it/concorsi/2026/")
    assert len(T.insiel_pages(read("at_insiel_asfo.html"))) >= 1
    jobs = [c.job for c in calls(items, "at-asfo")]
    assert jobs and all(j.sector == "pubblico" and j.location_district == "Friuli-Venezia Giulia" for j in jobs)
    # Avviso interno riservato al personale dipendente: fuori.
    assert not any("Medico Competente" in j.description for j in jobs)


def test_insiel_sections_cro_and_facts_only_description():
    items = T.parse_insiel(read("at_insiel_cro.html"), "https://www.cro.sanita.fvg.it", NOW)
    fisico = next(i for i in items if "DIRIGENTE FISICO" in i.title)
    assert fisico.published == date(2026, 12, 4) and fisico.deadline == date(2027, 1, 3)
    job = build_call(fisico, SRC["at-cro-aviano"], NOW).job
    # Titolo ufficiale invariato (maiuscole comprese) in testa alla descrizione, citazione della fonte in coda.
    assert job.description.startswith(fisico.title)
    assert job.description.rstrip().endswith("Fonte: Amministrazione Trasparente — Centro di Riferimento Oncologico di Aviano IRCCS (CRO Aviano).")
    assert "art. 19 D.Lgs. 33/2013" in job.description
    assert job.expires_at.startswith("2027-01-03") and job.location_concelho == "Aviano"


def test_burlo_table():
    items = T.parse_burlo(read("at_burlo.html"), NOW)
    tpall = next(i for i in items if "prevenzione ambienti" in i.title)
    assert tpall.deadline == date(2026, 12, 10) and tpall.published == date(2026, 11, 25)
    assert tpall.ident == "13971" and tpall.url.endswith(".pdf")
    jobs = [c.job for c in calls(items, "at-burlo")]
    assert jobs and not any("borsa di studio" in j.description.lower() for j in jobs)
    # «Selezione interna»: fuori.
    assert not any(i.section == "Selezione interna" for i in items if build_call(i, SRC["at-burlo"], NOW))


def test_openweb_only_active_rows():
    items = T.parse_openweb(read("at_openweb_agrigento.html"), "https://trasparenza.aspag.it", NOW)
    assert items and all("bando_trasparenza.php" in i.url for i in items)
    assert all(i.deadline for i in items)
    assert any(i.title.endswith("[...]") for i in items)  # completati dal dettaglio in list_openweb
    full = T.openweb_full_title('<h4>Oggetto:\n Indizione avviso pubblico per TSRM nell&#39;ambito del progetto &#8220;X&#8221;.   </h4>')
    assert full == "Indizione avviso pubblico per TSRM nell'ambito del progetto “X”."


def test_caltanissetta_cards():
    items = T.parse_caltanissetta(read("at_caltanissetta.html"), NOW)
    assert items and not any(i.title.upper().startswith("ASP MESSINA") for i in items)
    mu = next(i for i in items if "13 POSTI" in i.title)
    assert mu.published == date(2026, 12, 1) and mu.deadline == date(2026, 12, 31) and mu.section == ""
    job = build_call(mu, SRC["at-asp-caltanissetta"], NOW).job
    assert job.profession == "Medicina" and job.location_district == "Sicilia"


def test_palermo_rows_and_fake_deadline():
    items = T.parse_palermo(read("at_palermo.html"), NOW)
    assert items and all(i.url.endswith(".pdf") for i in items)
    assert items[0].ident == "148_2026" and items[0].deadline == date(2026, 12, 17)
    # Selezioni interne fuori.
    assert not any("SELEZIONE INTERNA" in c.job.description for c in calls(items, "at-asp-palermo"))
    far = T._item("x", "Avviso pubblico per infermieri", "https://x/a.pdf", date(2086, 5, 29), date(2026, 5, 29), "", NOW)
    assert far.deadline is None
