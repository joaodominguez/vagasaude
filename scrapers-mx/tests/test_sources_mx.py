from datetime import datetime, timezone
from pathlib import Path

from common.normalize import guess_district, guess_profession, is_non_health_title
from common.sanitize import strip_contacts
from sources import SCRAPERS
from sources.dof_vacantes import parse_feed
from sources.hospital_angeles import _company, parse_job, sitemap_urls

FIX = Path(__file__).parent / "fixtures"
URL = "https://talento.hospitalangeles.com/trabajo/enfermera-general-3/"


def test_registry():
    assert {"hospital-angeles", "dof-vacantes"} <= set(SCRAPERS)


def test_angeles_job_parsed():
    html = (FIX / "angeles_job.html").read_text(encoding="utf-8")
    job = parse_job(html, URL, now=datetime(2026, 12, 14, tzinfo=timezone.utc))
    assert job and job.profession == "Enfermería" and job.location_district == "Jalisco"
    assert job.application_url == URL and job.sector == "privado" and job.expires_at == "2026-12-18"
    assert len(job.description) > 200 and "@" not in job.description


def test_angeles_expired_is_dropped():
    html = (FIX / "angeles_job.html").read_text(encoding="utf-8")
    assert parse_job(html, URL, now=datetime(2027, 1, 1, tzinfo=timezone.utc)) is None


def test_sitemap_urls():
    xml = "<loc>https://talento.hospitalangeles.com/job-listings/</loc><loc>https://talento.hospitalangeles.com/trabajo/a/</loc>"
    assert sitemap_urls(xml) == ["https://talento.hospitalangeles.com/trabajo/a/"]


def test_company_name():
    assert _company("HOSPITALES ANGELES CIUDAD DE MEXICO") == "Hospital Ángeles Ciudad de México"


def test_districts():
    assert guess_district("Coyoacán, CDMX") == "Ciudad de México"
    assert guess_district("Monterrey, Nuevo León, México") == "Nuevo León"
    assert guess_district("xx") == "México"


def test_professions():
    assert guess_profession("Enfermera general") == "Enfermería"
    assert guess_profession("Médico especialista en cardiología") == "Medicina"
    assert is_non_health_title("Guardia de seguridad")


def test_contacts_stripped():
    out = strip_contacts("Envía tu CV a rh@hospital.mx o llama al 55 1234 5678")
    assert "@" not in out and "5678" not in out


def test_dof_feed_empty():
    xml = '<?xml version="1.0" encoding="ISO-8859-1" ?><rss version="2.0"><channel><title>x</title></channel></rss>'
    assert parse_feed(xml) == []
