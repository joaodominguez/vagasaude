import shutil
from datetime import date, datetime, timezone
from pathlib import Path

import pytest

from sources import aou_modena as A

FX = Path(__file__).parent / "fixtures"
TODAY = date(2026, 12, 14)
NOW = datetime(2026, 12, 14, 9, tzinfo=timezone.utc)


def read(name):
    return (FX / name).read_text(encoding="utf-8")


def by_id(entries, pid):
    return next(e for e in entries if e.page_id == pid)


def test_parse_list_dates_and_titles():
    es = A.parse_list(read("aou_modena_concorsi.html"), "concorso")
    assert len(es) == 5
    t = by_id(es, 7621)
    assert t.published == date(2026, 12, 12) and t.deadline == date(2027, 1, 11)
    assert t.url.endswith("/IDPagina/7621") and "SCADENZA" not in t.title and "&nbsp;" not in t.title


def test_title_deadline_wins_over_fake_list_deadline():
    e = by_id(A.parse_list(read("aou_modena_mobilita.html"), "mobilita"), 6258)
    assert e.deadline == date(2024, 9, 20) and e.deadline_in_title
    assert A.skip_reason(e, TODAY) == "expired"


def test_skip_reasons():
    es = A.parse_list(read("aou_modena_concorsi.html"), "concorso") + A.parse_list(read("aou_modena_incarichi.html"), "incarico")
    reasons = {e.page_id: A.skip_reason(e, TODAY) for e in es}
    assert reasons[7621] is None and reasons[7597] is None
    assert reasons[7576] == "expired" and reasons[7548] == "expired"
    assert reasons[7578] == "expired"            # incarico scaduto il 10/12
    assert reasons[5058] == "far_deadline"       # 31/12/2037 fittizia
    assert reasons[7186] is None


def test_stabilizzazione_is_not_recruitment():
    e = A.Entry(1, "concorso", "Avviso pubblico per la procedura di stabilizzazione del personale del COMPARTO: n. 8 posti di Operatore Sociosanitario",
                "u", date(2026, 11, 13), date(2027, 1, 1))
    assert A.skip_reason(e, TODAY) == "not_recruitment"


def test_non_health_dropped():
    e = A.Entry(2, "concorso", "Concorso pubblico per 1 posto di Collaboratore Amministrativo Professionale", "u", None, date(2027, 1, 1))
    assert A.skip_reason(e, TODAY) == "non_health"


def test_parse_detail_finds_bando_pdf():
    body, pdf = A.parse_detail(read("aou_modena_detail_7621.html"))
    assert pdf and "ServeAttachment" in pdf and "mode=download" in pdf and "&amp;" not in pdf
    assert "Chirurgia Toracica" not in body or len(body) < 400


@pytest.mark.skipif(shutil.which("pdftotext") is None, reason="pdftotext (poppler) non installato")
def test_job_from_pdf():
    e = by_id(A.parse_list(read("aou_modena_concorsi.html"), "concorso"), 7621)
    body, _ = A.parse_detail(read("aou_modena_detail_7621.html"))
    pdf = A.pdf_text((FX / "aou_modena_bando_7621.pdf").read_bytes())
    assert "REQUISITI PER L’AMMISSIONE" in pdf and "Laurea in Medicina e Chirurgia" in pdf
    job = A.build_job(e, body, pdf, NOW)
    assert job.title == "Concorso pubblico per 1 posto di Dirigente Medico – Chirurgia Toracica — AOU Modena"
    assert job.company == "Azienda Ospedaliero-Universitaria di Modena" and job.location_district == "Emilia-Romagna"
    assert job.profession == "Medicina" and job.contract_type == "Tempo indeterminato" and job.specialty == "Chirurgia Toracica"
    assert job.expires_at.startswith("2027-01-11") and job.application_url.endswith("/IDPagina/7621") and job.source == "aou-modena"
    assert "REQUISITI" in job.description and len(job.description) > 1500
    assert job.requirements and "Laurea in Medicina e Chirurgia" in job.requirements


def test_scanned_pdf_without_text_is_discarded():
    e = by_id(A.parse_list(read("aou_modena_incarichi.html"), "incarico"), 7616)
    body, _ = A.parse_detail(read("aou_modena_detail_7616.html"))
    # La scheda ripete soltanto il titolo e il PDF e' una scansione (testo vuoto): niente descrizione, niente offerta.
    assert A.build_job(e, body, "", NOW) is None


def test_title_only_is_never_published():
    e = A.Entry(3, "concorso", "Concorso pubblico per 1 posto di Infermiere", "u", None, date(2027, 1, 1))
    assert A.build_job(e, "", "", NOW) is None
    assert A.build_job(e, "Concorso pubblico per 1 posto di Infermiere", "", NOW) is None


def test_specializzandi_title_and_temporary_contract():
    e = A.Entry(7392, "avviso", "Avviso Pubblico per il conferimento di incarichi temporanei riservato a medici specializzandi in applicazione art.2-ter c.5 "
                "della L.27/20 e ss.mm.ii. - Scuola di Specializzazione di Urologia", "u", date(2026, 6, 26), date(2026, 12, 31))
    job = A.build_job(e, "", "Testo del bando. " * 60, NOW)
    assert job.title == "Avviso a tempo determinato per Medici Specializzandi – Urologia — AOU Modena"
    assert job.contract_type == "Tempo determinato"


def test_indeterminato_not_read_as_determinato():
    e = A.Entry(7597, "concorso", "Concorso pubblico per la copertura a tempo indeterminato di n. 6 posti di “Tecnico Sanitario di Laboratorio Biomedico – Area dei Professionisti della Salute”",
                "u", date(2026, 11, 25), date(2026, 12, 24))
    job = A.build_job(e, "", "Testo del bando. " * 60, NOW)
    assert job.contract_type == "Tempo indeterminato" and job.profession == "Tecnici sanitari"
