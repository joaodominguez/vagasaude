"""Parsing tests for the Nigerian sources, run against saved real responses (no network)."""
import json
from pathlib import Path

import pytest

from sources import SCRAPERS, DISABLED_SCRAPERS
from sources import cedarcrest, fcc_recruitment, garki, jhpiego, kelina, lily, nohil, reliefweb
from sources import _workday

FX = Path(__file__).parent / "fixtures"


def read(name: str) -> str:
    return (FX / name).read_text(encoding="utf-8")


def no_contacts(text: str) -> bool:
    return "@" not in text and "+234" not in text


def test_registry():
    assert set(SCRAPERS) == {"jhpiego", "reliefweb", "nohil", "kelina", "lily-hospitals", "garki-hospital", "cedarcrest", "fcc-recruitment", "myjobmag"}
    assert set(DISABLED_SCRAPERS) == {"irc", "fhi360"}
    assert SCRAPERS["fcc-recruitment"].kind == "notices"
    for cls in SCRAPERS.values():
        assert cls.slug and cls.name


# --- NOHIL -------------------------------------------------------------------------------------
def test_nohil():
    jobs = nohil.parse_vacancies(read("nohil_vacancy.html"))
    assert len(jobs) == 10
    first = jobs[0]
    assert first.title == "Junior Resident II (Ortho & Trauma)"
    assert first.sector == "public" and first.location_district == "Lagos"
    assert first.profession == "Doctors"
    assert "Salary grade: CONMESS 03" in first.description
    assert first.expires_at == "2026-12-28" and first.published_at == "2026-11-16"
    assert first.salary is None and "₦" not in first.description
    assert jobs[3].profession == "Nursing & Midwifery" and "CONHESS 09" in jobs[3].description
    assert len({j.source_id for j in jobs}) == 10
    assert first.application_url.startswith("https://www.nohlagos.gov.ng/vacancy/")


# --- Lily --------------------------------------------------------------------------------------
def test_lily():
    jobs = lily.parse_careers(read("lily_careers.html"))
    assert [(j.title, j.location_concelho) for j in jobs] == [
        ("Medical Consultant", "Warri"), ("HR Specialist", "Warri"),
        ("Medical Consultant", "Benin"), ("Medical Consultant", "Port Harcourt")]
    assert [j.location_district for j in jobs] == ["Delta", "Delta", "Edo", "Rivers"]
    assert all(j.sector == "private" and j.published_at is None and j.expires_at is None for j in jobs)
    assert len({j.source_id for j in jobs}) == 4
    assert all(no_contacts(j.description) for j in jobs)


# --- Garki -------------------------------------------------------------------------------------
def garki_post(name, url):
    return garki.parse_post(read(f"garki_{name}.html"), url, "", None)


def test_garki_list():
    posts = garki.parse_list(read("garki_vacancies.html"))
    assert len(posts) == 4 and posts[0]["date"] == "2026-10-18"
    assert posts[3]["url"].endswith("/vacancies-in-our-dental-clinic/")


def test_garki_multi_role_post_one_job_per_role():
    jobs = garki_post("vacancies-in-our-dental-clinic", "https://garkihospital.com/vacancies-in-our-dental-clinic/")
    assert [j.title for j in jobs] == ["Dental Surgeon", "Dental Therapist", "Dental Technician"]
    assert all(j.profession == "Dentistry" and j.sector == "private" for j in jobs)
    assert all(j.application_url == "https://garkihospital.com/vacancies-in-our-dental-clinic/" for j in jobs)
    assert all(no_contacts(j.description) and "careers@" not in j.description for j in jobs)
    assert len({j.source_id for j in jobs}) == 3
    assert jobs[0].published_at == "2026-09-08"


def test_garki_single_role_post_is_one_job():
    jobs = garki_post("vacancy-for-internal-auditors", "https://garkihospital.com/vacancy-for-internal-auditors/")
    assert len(jobs) == 1 and jobs[0].title == "Internal Auditor"
    assert jobs[0].location_district == "Federal Capital Territory"


def test_garki_expired_deadline_is_skipped():
    # the accountants advert states "Application Deadline: 3rd November 2026" (already past on 08/12/2026)
    assert garki_post("vacancy-for-accountants", "https://garkihospital.com/vacancy-for-accountants/") == []


# --- Cedarcrest --------------------------------------------------------------------------------
def test_cedarcrest():
    urls, total = cedarcrest.parse_list(read("cedarcrest_jobs.html"))
    assert urls == ["https://cedarcresthospitals.com/jobs/software-officer/"] and total == 1
    job = cedarcrest.parse_job(read("cedarcrest_job_software-officer.html"), urls[0])
    assert job.title == "Software Officer" and job.company == "Cedarcrest Hospitals"
    assert job.sector == "private" and job.published_at == "2026-09-09"
    assert job.profession == "Other" and job.application_url == urls[0]
    assert "Key Responsibilities" in job.description


# --- ReliefWeb ---------------------------------------------------------------------------------
def test_reliefweb_list_and_job():
    items = reliefweb.parse_list(read("reliefweb_ng_health.html"))
    assert len(items) == 2
    assert items[0]["countries"] == ["Nigeria"] and not items[0]["multi_country"]
    assert items[1]["multi_country"]
    job = reliefweb.parse_job(read("reliefweb_job_4241375.html"), items[0]["url"], items[0]["organisation"])
    assert job.company == "ALIMA" and job.sector == "ngo"
    assert job.location_district == "Yobe" and job.profession == "Nursing & Midwifery"
    assert job.published_at == "2026-12-04" and job.expires_at == "2026-12-25"
    assert job.source_id == "reliefweb-4241375" and job.application_url == items[0]["url"]
    assert "How to apply" in job.description and no_contacts(job.description)


def test_reliefweb_multi_country_posting_is_skipped():
    url = "https://reliefweb.int/job/4240450/regional-deputy-director-africa-vision-access-program"
    assert reliefweb.parse_job(read("reliefweb_job_4240450.html"), url, "Vital Strategies") is None


# --- FCC (notices) -----------------------------------------------------------------------------
def fcc_items():
    return {i["organisation"]: i for i in fcc_recruitment.parse_list(read("fcc_recruitment.html"))}


def test_fcc_health_filter():
    items = fcc_items()
    assert len(items) == 6
    health = [o for o in items if fcc_recruitment.is_health_org(o)]
    assert sorted(health) == sorted([
        "Usmanu Danfodiyo University Teaching Hospital, Sokoto",
        "Obafemi Awolowo University Teaching Hospitals Complex, Ile-Ife",
        "Nnamdi Azikiwe University Teaching Hospital"])
    assert not fcc_recruitment.is_health_org("Federal University Wukari")
    assert fcc_recruitment.is_health_org("Federal Medical Centre, Abeokuta")
    assert fcc_recruitment.is_health_org("Federal Neuro-Psychiatric Hospital, Yaba")
    assert not fcc_recruitment.is_health_org("Federal College of Education, Kontagora")


def test_fcc_exact_closing_date():
    item = fcc_items()["Usmanu Danfodiyo University Teaching Hospital, Sokoto"]
    n = fcc_recruitment.parse_notice(read("fcc_job_usman-danfodiyo-univ.html"), item)
    assert n["closes_at"] == "2026-12-09" and n["closes_at_precision"] == "exact"
    assert "closes_at_estimate" not in n
    assert n["advert_date"] == "2026-10-28" and n["state"] == "Sokoto"
    assert n["apply_method"] == "paper" and n["apply_url"] is None
    assert "Pharmacist" in n["roles"] and len(n["roles"]) == 9
    assert n["sector"] == "health" and n["source_name"] == "Federal Character Commission"
    assert n["official_url"] == item["url"] and len(n["summary"]) <= 1500
    assert no_contacts(json.dumps(n))


def test_fcc_relative_closing_date_is_never_exact():
    item = fcc_items()["Nnamdi Azikiwe University Teaching Hospital"]
    n = fcc_recruitment.parse_notice(read("fcc_job_nnamdi-azikiwe-unive.html"), item)
    assert n["closes_at"] is None and n["closes_at_precision"] == "relative"
    assert "six weeks" in n["closing_basis"].lower()
    assert n["closes_at_estimate"] == "2026-11-21"  # 10 Oct 2026 + 6 weeks, an estimate only
    assert n["apply_method"] == "form" and n["apply_url"] == "https://forms.gle/WNMamVAHUwrB5ayg9"
    assert n["state"] == "Anambra"
    assert not any(k for k in n if k.startswith("closes_at") and n[k] and k == "closes_at")


def test_fcc_portal_advert_and_schema_keys():
    item = fcc_items()["Obafemi Awolowo University Teaching Hospitals Complex, Ile-Ife"]
    n = fcc_recruitment.parse_notice(read("fcc_job_obafemi-awolowo-univ.html"), item)
    assert n["closes_at"] is None and n["closes_at_precision"] == "relative"
    assert n["apply_method"] == "portal" and n["apply_url"] == "http://www.oauthc.gov.ng"
    assert n["state"] == "Osun" and len(n["roles"]) > 40
    for key in ("source_id", "title", "organisation", "state", "sector", "advert_date", "closes_at", "closes_at_precision",
                "closing_basis", "positions_summary", "roles", "requirements", "apply_method", "official_url", "apply_url",
                "summary", "source_name", "source_url"):
        assert key in n
    assert n["source_url"] == "https://fcc.gov.ng/recruitment/"


def test_fcc_closing_parser_unknown():
    assert fcc_recruitment.parse_closing("Applications are invited.", "2026-10-01")["closes_at_precision"] == "unknown"


# --- Kelina ------------------------------------------------------------------------------------
def test_kelina_dedupes_hidden_layout_copy():
    jobs = kelina.parse_career(read("kelina_career.html"))
    assert len(jobs) == 21  # the page has 44 accordion items: 23 are a hidden legacy copy
    keys = {(j.title, j.location_district) for j in jobs}
    assert len(keys) == 21
    assert all(j.sector == "private" and j.published_at is None and j.expires_at is None for j in jobs)
    assert all(j.application_url == "https://www.kelinahospital.com/career/" for j in jobs)
    assert all(no_contacts(j.description) for j in jobs)
    pharm = next(j for j in jobs if j.title == "Pharmacist")
    assert pharm.location_district == "Lagos" and pharm.profession == "Pharmacy"
    mo = [j for j in jobs if j.title == "Medical Officer"]
    assert {j.location_district for j in mo} == {"Lagos", "Federal Capital Territory"}
    assert len({j.source_id for j in jobs}) == 21


# --- Jhpiego -----------------------------------------------------------------------------------
def test_jhpiego_sitemap():
    entries = jhpiego.parse_sitemap(read("jhpiego_sitemap.xml"))
    assert len(entries) == 71 and entries[0]["id"] == "8697" and entries[0]["lastmod"]


def test_jhpiego_keeps_only_nigeria_by_country():
    url = "https://jobs-jhpiego.icims.com/jobs/{}/x/job"
    ng = jhpiego.parse_job(read("jhpiego_job_8797.html"), url.format(8797))
    assert ng.location_district == "Ekiti" and ng.location_concelho == "Ado-Ekiti"
    assert ng.sector == "ngo" and ng.company == "Jhpiego" and ng.published_at == "2026-12-03"
    assert ng.expires_at is None  # iCIMS validThrough is an automatic 1-year default
    assert ng.profession == "Public Health & Programmes"
    abuja = jhpiego.parse_job(read("jhpiego_job_8801.html"), url.format(8801))
    assert abuja.location_district == "Federal Capital Territory"
    # US-based "Sr. Program Manager, Nigeria" and an Indonesian post are not Nigeria posts
    assert jhpiego.parse_job(read("jhpiego_job_8325.html"), url.format(8325)) is None
    assert jhpiego.parse_job(read("jhpiego_job_8961.html"), url.format(8961)) is None


# --- Workday (IRC / FHI 360), synthetic fixtures -----------------------------------------------
def test_workday_build_job_health_nigeria():
    info = json.loads(read("workday_detail_health_synthetic.json"))["jobPostingInfo"]
    job = _workday.build_job(info, source="irc", company="International Rescue Committee",
                             apply_url=info["externalUrl"], source_id="irc-R0001")
    assert job.sector == "ngo" and job.location_district == "Borno" and job.profession == "Pharmacy"
    assert job.published_at == "2026-12-01" and "@" not in job.description and "803" not in job.description


def test_workday_drops_non_health_and_non_nigeria():
    info = json.loads(read("workday_detail_finance_synthetic.json"))["jobPostingInfo"]
    assert _workday.build_job(info, source="irc", company="x", apply_url="u", source_id="i") is None
    kenya = {"title": "Health Officer", "location": "Nairobi, Kenya", "jobDescription": "health health health"}
    assert _workday.build_job(kenya, source="irc", company="x", apply_url="u", source_id="i") is None


def test_workday_cloudflare_challenge_is_not_bypassed():
    class R:
        status_code = 429
        headers = {"content-type": "text/html"}
        text = "<html>Security Check Enable JavaScript and cookies</html>"

    with pytest.raises(_workday.WorkdayBlocked):
        _workday.check_response(R())


# --- MyJobMag (aggregator feed, synthetic fixture) ---------------------------------------------------
def test_myjobmag_feed():
    from datetime import datetime, timezone
    from sources import myjobmag

    feed = myjobmag.parse_feed((FX / "myjobmag_aggregate_feed.xml").read_bytes())
    assert len(feed) == 6
    accepted = [raw for raw in feed if myjobmag.accept(raw)]
    # 2 = too short (no summaries), 3 = sales, 4 = Cedarcrest (direct source), 6 = teacher (schooljobs.ng)
    assert [raw["id"] for raw in accepted] == ["1", "5"]
    job = myjobmag.to_payload(accepted[0])
    assert job.title == "Medical Officer" and job.company == "Example Specialist Hospital"
    assert job.location_district == "Lagos" and job.location_concelho is None
    assert job.profession == "Doctors" and job.sector == "private" and job.contract_type == "Permanent"
    assert job.expires_at == "2026-12-22" and job.published_at.startswith("2026-12-09T12:07:05")
    assert job.application_url == "https://www.myjobmag.com/a_fields.php?id=1" and job.source_id == "myjobmag-1"
    assert "₦400,000" in job.description and "Ã" not in job.description
    assert no_contacts(job.description) and "08031234567" not in job.description and "Jane Doe" not in job.description
    assert "Provide safe clinical care" in job.description and "item 5" in job.description  # full text, not an excerpt
    # cache: kept until the closing date, dropped afterwards
    now = datetime(2026, 12, 10, tzinfo=timezone.utc)
    cache = myjobmag.merge({}, feed, now)
    assert set(cache) == {"1", "5"}
    assert set(myjobmag.merge(cache, [], datetime(2026, 12, 23, tzinfo=timezone.utc))) == {"5"}  # 5: no date -> 30 days
    assert myjobmag.merge(cache, [], datetime(2027, 1, 9, tzinfo=timezone.utc)) == {}


def test_myjobmag_mojibake():
    from sources.myjobmag import fix_mojibake

    def enc(text, times):
        for _ in range(times):
            text = text.encode("utf-8").decode("latin-1")
        return text

    assert fix_mojibake("century." + enc("\u00a0", 4) + " Pay ₦5") == "century.  Pay ₦5"
    assert fix_mojibake("Salary " + enc("₦", 3) + "400,000") == "Salary ₦400,000"
    assert fix_mojibake("It" + "’".encode("utf-8").decode("cp1252") + "s fine") == "It’s fine"
    assert fix_mojibake("Ação já, café") == "Ação já, café"
