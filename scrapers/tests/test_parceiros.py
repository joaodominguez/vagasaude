"""Fonte `parceiros` (vagas enviadas por email pelas empresas, 16/12/2026)."""
from datetime import date

from sources.parceiros import ParceirosScraper, load_entries, problem, to_payload

TODAY = date(2026, 12, 16)
_TEXT = "Realizar consultas de optometria e contactologia e acompanhar os clientes da loja. " * 3


def _entry(**over):
    base = {
        "id": "x1", "partner": "acme", "title": "Optometrista", "company": "Acme",
        "district": "Setúbal", "profession": "Técnico de Saúde", "sector": "privado",
        "description": _TEXT, "application_url": "https://acme.pt/candidatura", "published_at": "2026-12-16T00:00:00+00:00",
    }
    base.update(over)
    return base


def test_real_file_is_publishable():
    entries = load_entries()
    assert entries and all(problem(e, TODAY) is None for e in entries)
    assert len({(e["partner"], e["id"]) for e in entries}) == len(entries)


def test_rules_drop_short_masked_missing_and_expired():
    assert problem(_entry(), TODAY) is None
    assert "curta" in problem(_entry(description="Venha trabalhar connosco!"), TODAY)
    assert "mascarado" in problem(_entry(description=_TEXT + " Envie CV para ---@---"), TODAY)
    assert "em falta" in problem(_entry(application_url=""), TODAY)
    assert "prazo passou" in problem(_entry(until="2026-12-15"), TODAY)
    assert problem(_entry(until="2026-12-16"), TODAY) is None
    assert "sector" in problem(_entry(sector="Privado"), TODAY)


def test_payload_fields():
    job = to_payload(_entry(until="2027-01-31"), "parceiros")
    assert job.source == "parceiros" and job.source_id == "acme:x1"
    assert job.expires_at == "2027-01-31T23:59:59+00:00"
    assert to_payload(_entry(), "parceiros").expires_at is None


def test_fetch_marks_complete(tmp_path, monkeypatch):
    f = tmp_path / "p.json"
    f.write_text('[{"id": "a"}]', encoding="utf-8")
    monkeypatch.setenv("PARCEIROS_FILE", str(f))
    s = ParceirosScraper()
    assert s.fetch() == [] and s.last_listings_complete is True
