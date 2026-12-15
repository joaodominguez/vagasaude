from datetime import datetime, timezone
from pathlib import Path

from common.normalize import guess_profession, is_clinical_title, normalize_title
from sources import SCRAPERS
from sources.pandape_mx import dedupe_cards, format_salary, parse_detail, parse_listing_page
from sources.tecsalud import dedupe, parse_job, sitemap_urls

FIX = Path(__file__).parent / "fixtures"
TEC_URL = "https://jobs.tec.mx/tec-salud/job/San-Pedro-Garza-Garc%C3%ADa-Licenciada-en-Enfermer%C3%ADa-UTIM/1455561900/"
NOW = datetime(2026, 12, 14, tzinfo=timezone.utc)


def test_registry_has_new_sources():
    assert {"tecsalud", "lm-polanco", "axa-keralty", "medica-sur"} <= set(SCRAPERS)


def test_tecsalud_job():
    job = parse_job((FIX / "tecsalud_job.html").read_text(encoding="utf-8"), TEC_URL, NOW)
    assert job and job.company == "TecSalud" and job.profession == "Enfermería"
    assert job.location_district == "Nuevo León" and job.location_concelho == "San Pedro Garza García"
    assert job.application_url == TEC_URL and "/talentcommunity/" not in job.application_url
    assert job.source_id == "1455561900" and job.expires_at == "2027-02-07" and job.published_at == "2026-12-03"
    assert len(job.description) >= 200 and "@" not in job.description


def test_tecsalud_expired_is_dropped():
    html = (FIX / "tecsalud_job.html").read_text(encoding="utf-8")
    assert parse_job(html, TEC_URL, datetime(2027, 3, 1, tzinfo=timezone.utc)) is None


def test_tecsalud_sitemap_only_tecsalud_brand():
    xml = (
        "<loc>https://jobs.tec.mx/tec-salud/job/A/1/</loc><loc>https://jobs.tec.mx/tecnologico-de-monterrey/job/B/2/</loc>"
        "<loc>https://jobs.tec.mx/universidad-tecmilenio/job/C/3/</loc>"
    )
    assert sitemap_urls(xml) == ["https://jobs.tec.mx/tec-salud/job/A/1/"]


def test_tecsalud_dedupe_title_city():
    job = parse_job((FIX / "tecsalud_job.html").read_text(encoding="utf-8"), TEC_URL, NOW)
    assert len(dedupe([job, job])) == 1


def test_pandape_listing():
    items, meta = parse_listing_page((FIX / "pandape_listing.html").read_text(encoding="utf-8"))
    assert len(items) == 20 and meta["is_last"] is False and meta["total"] and items[0]["id"] == "14399395"
    assert items[0]["title"] == "Medico colposcopista" and items[0]["location"] == "Benito Juárez"


def test_pandape_detail():
    items, _ = parse_listing_page((FIX / "pandape_listing.html").read_text(encoding="utf-8"))
    url = "https://lmpolanco.pandape.computrabajo.com/Detail/14399395"
    job = parse_detail((FIX / "pandape_detail.html").read_text(encoding="utf-8"), url, "14399395", "lm-polanco", "LM", items[0])
    assert job and job.title == "Médico colposcopista" and job.profession == "Medicina"
    assert job.company == "Laboratorio Médico Polanco" and job.location_district == "Ciudad de México"
    assert job.application_url == url and "/Apply/" not in job.application_url
    assert job.salary == "$18,000 – $20,000 MXN al mes" and job.contract_type == "Indefinido"
    assert job.published_at == "2026-12-09" and len(job.description) >= 200 and "\xa0" not in job.description


def test_pandape_short_description_dropped():
    html = '<script type="application/ld+json">{"@type":"JobPosting","title":"Enfermera general","description":"Corta"}</script>'
    assert parse_detail(html, "u", "1", "lm-polanco", "LM") is None


def test_pandape_dedupe_cards():
    cards = [{"id": "1", "title": "Enfermera", "location": "Tlalpan"}, {"id": "2", "title": "Enfermera", "location": "Tlalpan"},
             {"id": "3", "title": "Enfermera", "location": "Coyoacán"}]
    assert [c["id"] for c in dedupe_cards(cards, "X")] == ["1", "3"]


def test_salary_format():
    assert format_salary({"value": {"minValue": 10829.0, "unitText": "MONTH"}}) == "$10,829 MXN al mes"
    assert format_salary(None) is None


def test_anesthesia_assistant_is_not_medicina():
    assert guess_profession("Profesional Asistente De Anestesia Cdmx") == "Técnico sanitario"
    assert guess_profession("Médico anestesiólogo") == "Medicina"
    assert guess_profession("Médico Radiólogo con alta especialidad en Resonancia magnética") == "Medicina"
    assert guess_profession("Técnico Radiólogo") == "Técnico sanitario"


def test_clinical_filter():
    for ok in ("Enfermera general", "Químico analista Inmunología", "Camillero/a", "Odontopediatra", "Técnico Laboratorista Clínico"):
        assert is_clinical_title(ok), ok
    for bad in ("Recepcionista Clinica", "Ejecutivo comercial", "Auxiliar de limpieza", "Gerente de Sucursal CDMX",
                "Promotor de salud dental", "Analista Administrativo CDMX", "Auxiliar de Almacén Hospitalario"):
        assert not is_clinical_title(bad), bad


def test_normalize_title():
    assert normalize_title("Auxiliar De Admision Y Cajas") == "Auxiliar de admisión y cajas"
    assert normalize_title("ENFERMERA GENERAL EN QUIROFANO") == "Enfermera general en quirófano"
    assert normalize_title("Medico Especialista Urgencias Cdmx") == "Médico especialista urgencias CDMX"
    assert normalize_title("Auxiliar De Admisión Y Cajaauxiliar De Admisión Y Caja Cdmx") == "Auxiliar de admisión y caja CDMX"
    assert normalize_title("Enfermera especialista en UTIA") == "Enfermera especialista en UTIA"  # ya normal: no se toca


def test_disambiguate_titles_same_state_different_city():
    from common.models import JobPayload
    from common.normalize import disambiguate_titles

    def mk(i, city):
        return JobPayload(title="Flebotomista", company="X", location_district="Ciudad de México", location_concelho=city,
                          profession="Técnico sanitario", specialty=None, sector="privado", contract_type=None, description="d" * 250,
                          requirements=None, salary=None, application_url="u", source="s", source_id=str(i), published_at=None)
    jobs = disambiguate_titles([mk(1, "Coyoacán"), mk(2, "Tlalpan"), mk(3, "Tlalpan")])
    assert [j.title for j in jobs] == ["Flebotomista – Coyoacán", "Flebotomista – Tlalpan", "Flebotomista – Tlalpan"]


NEW = {
    "pandape_new_mac_14138893.html": ("14138893", "hospitales-mac", "Hospitales MAC"),
    "pandape_new_consulmed_14418634.html": ("14418634", "grupo-consulmed", "Grupo Consulmed"),
    "pandape_new_joya_14391725.html": ("14391725", "hospital-joya", "Hospital Joya"),
    "pandape_new_labsm_14411116.html": ("14411116", "laboratorios-santa-maria", "Laboratorios Santa María"),
    "pandape_new_bupa_14310997.html": ("14310997", "bupa-mx", "Bupa México"),
    "pandape_new_santacarmen_14388761.html": ("14388761", "santa-carmen", "Médica Santa Carmen"),
    "pandape_new_espanolveracruz_14407632.html": ("14407632", "hospital-espanol-veracruz", "Hospital Español de Veracruz"),
    "pandape_new_satelite_14259405.html": ("14259405", "corporativo-hospital-satelite", "Hospital Satélite"),
}


def test_new_pandape_accounts_registered_not_farmacias_similares():
    for _f, (_id, slug, _c) in NEW.items():
        assert slug in SCRAPERS
    assert not any("similares" in s for s in SCRAPERS)
    for _f, (_id, slug, _c) in NEW.items():
        cls = SCRAPERS[slug]
        assert cls.min_interval >= 5.0 and cls.use_default_company
        assert cls.extra_exclude.search("camillero") and cls.extra_exclude.search("enfermero unicamente coberturas lslp")
        assert not cls.extra_exclude.search("enfermero general")


def test_new_pandape_details_are_real_clinical_jobs():
    for fname, (job_id, slug, company) in NEW.items():
        html = (FIX / fname).read_text(encoding="utf-8")
        tenant = SCRAPERS[slug].tenant
        url = f"https://{tenant}.pandape.computrabajo.com/Detail/{job_id}"
        job = parse_detail(html, url, job_id, slug, company)
        assert job, fname
        assert len(job.description) >= 200 and "@" not in job.description, fname
        assert job.application_url == url and "/Apply/" not in url
        assert job.source == slug and job.source_id == job_id and is_clinical_title(job.title)


def test_non_mexican_posting_is_dropped():
    html = (FIX / "pandape_new_bupa_14310997.html").read_text(encoding="utf-8")
    url = "https://bupa.pandape.computrabajo.com/Detail/14310997"
    assert parse_detail(html, url, "14310997", "bupa-mx", "Bupa México")
    foreign = html.replace('"addressCountry"', '"addressCountryX"')
    # sin país: se acepta; con otro país: se descarta
    assert parse_detail(foreign, url, "14310997", "bupa-mx", "Bupa México")
    import re as _re
    m = _re.search(r'"addressCountry"\s*:\s*"[^"]*"', html)
    if m:
        other = html.replace(m.group(0), '"addressCountry":"CO"')
        assert parse_detail(other, url, "14310997", "bupa-mx", "Bupa México") is None


# Listas reales (/Vacancies?PageNumber=1, 14-15/12/2026) de las 6 cuentas nuevas: si Pandapé cambia el HTML de la lista
# (a.card-vacancy, h3, href /Detail/<id>) estos tests fallan en vez de recoger 0 vacantes en silencio.
NEW_LISTS = {
    "pandape_newlist_mac.html": "pandape_new_mac_14138893.html",
    "pandape_newlist_consulmed.html": "pandape_new_consulmed_14418634.html",
    "pandape_newlist_joya.html": "pandape_new_joya_14391725.html",
    "pandape_newlist_labsm.html": "pandape_new_labsm_14411116.html",
    "pandape_newlist_bupa.html": "pandape_new_bupa_14310997.html",
    "pandape_newlist_santacarmen.html": "pandape_new_santacarmen_14388761.html",
    "pandape_newlist_espanolveracruz.html": "pandape_new_espanolveracruz_14407632.html",
    "pandape_newlist_satelite.html": "pandape_new_satelite_14259405.html",
}


def test_new_pandape_listings_yield_cards_with_id_and_title():
    for lname, dname in NEW_LISTS.items():
        items, meta = parse_listing_page((FIX / lname).read_text(encoding="utf-8"))
        assert len(items) >= 1, lname
        assert meta["total"] and meta["total"] >= len(items), lname
        assert meta["is_last"] is not None, lname
        for it in items:
            assert it["id"].isdigit() and len(it["id"]) >= 7, (lname, it)
            assert it["title"], (lname, it)
        assert len({it["id"] for it in items}) == len(items), lname  # sin duplicados
        assert any(it.get("location") for it in items), lname
        assert any(is_clinical_title(normalize_title(it["title"])) for it in items), lname


def test_new_pandape_list_ids_match_detail_id_format():
    from sources.pandape_mx import DETAIL_RE
    for lname, dname in NEW_LISTS.items():
        items, _ = parse_listing_page((FIX / lname).read_text(encoding="utf-8"))
        detail_id = dname.rsplit("_", 1)[1].split(".")[0]
        assert len(items[0]["id"]) == len(detail_id), lname  # mismo formato numérico que /Detail/<id>
        for it in items:
            m = DETAIL_RE.search(f"/Detail/{it['id']}")
            assert m and m.group(1) == it["id"]
        # una tarjeta de la lista alimenta parse_detail con la ficha real de la cuenta (id y URL coherentes)
        slug = next(s for _f, (jid, s, _c) in NEW.items() if jid == detail_id)
        company = NEW[dname][2]
        card = {"id": detail_id, "title": "x"}
        url = f"https://{SCRAPERS[slug].tenant}.pandape.computrabajo.com/Detail/{detail_id}"
        job = parse_detail((FIX / dname).read_text(encoding="utf-8"), url, detail_id, slug, company, card)
        assert job and job.source_id == detail_id and job.application_url.endswith(f"/Detail/{detail_id}")


def test_posting_without_real_description_is_not_published():
    # Médico General del Hospital Español de Veracruz (14/12/2026): el JSON-LD no trae descripción -> no se publica.
    html = (FIX / "pandape_nodesc_espanolveracruz_6406851.html").read_text(encoding="utf-8")
    url = "https://hospital-espanol-veracruz.pandape.computrabajo.com/Detail/6406851"
    assert parse_detail(html, url, "6406851", "hospital-espanol-veracruz", "Hospital Español de Veracruz") is None


def test_regions_of_veracruz_and_satelite_accounts():
    from common.normalize import guess_district
    assert guess_district("Veracruz", "Veracruz") == "Veracruz"
    assert guess_district("Naucalpan de Juárez", None) == "Estado de México"
    assert guess_district("Atizapán de Zaragoza", None) == "Estado de México"
    for fname, state in (("pandape_new_espanolveracruz_14407632.html", "Veracruz"), ("pandape_new_satelite_14259405.html", "Estado de México")):
        job_id, slug, company = NEW[fname]
        url = f"https://{SCRAPERS[slug].tenant}.pandape.computrabajo.com/Detail/{job_id}"
        job = parse_detail((FIX / fname).read_text(encoding="utf-8"), url, job_id, slug, company)
        assert job.location_district == state


def test_farmacias_similares_is_registered_but_not_active():
    from sources import DISABLED_SCRAPERS
    assert "farmacias-similares" in DISABLED_SCRAPERS and "farmacias-similares" not in SCRAPERS
    assert DISABLED_SCRAPERS["farmacias-similares"].tenant == "farmacias-similares"


def test_farmacias_similares_strict_filter():
    from sources.pandape_mx import strict_clinical_title as ok
    for good in ("Doctor/a", "Medico General para Fundacion", "Médico Laboral en CEDIs", "Fisioterapeuta en Tampico, Tamps.",
                 "Enfermera en consultorio", "Nutriólogo/a", "Cirujano Dentista", "Químico Farmacéutico Biólogo (QFB)", "Responsable Sanitario"):
        assert ok(good), good
    for bad in ("Médico Veterinario //Puerto Vallarta", "Botarguero/a para Farmacias Similares en Toluca", "Dispensador/a de Medicamentos",
                "Asesor Médico", "Representante medico/ entrenador comercial en campo", "Cajero/a vendedor/a con experiencia en veterinaria",
                "Subjefe/a de farmacia", "Vendedor de farmacia", "Recepcionista en centros de salud", "Auxiliar de farmacia", "Gerente de farmacia"):
        assert not ok(bad), bad
