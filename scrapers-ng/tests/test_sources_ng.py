"""Parsing tests for the Nigerian sources, run against saved real responses (no network)."""
import json
from pathlib import Path

import pytest

from sources import SCRAPERS, DISABLED_SCRAPERS
from sources import cedarcrest, chai, eha_clinics, oracle_hcm, sfh, fcc_recruitment, garki, jhpiego, kelina, lily, nohil, reliefweb
from sources import _workday

FX = Path(__file__).parent / "fixtures"


def read(name: str) -> str:
    return (FX / name).read_text(encoding="utf-8")


def no_contacts(text: str) -> bool:
    return "@" not in text and "+234" not in text


def test_registry():
    assert set(SCRAPERS) == {"jhpiego", "reliefweb", "nohil", "kelina", "lily-hospitals", "garki-hospital", "cedarcrest", "fcc-recruitment", "myjobmag", "jobberman", "sfh", "eha-clinics", "oracle-hcm-ng", "chai"}
    assert set(DISABLED_SCRAPERS) == {"irc", "fhi360", "fuzu"}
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


INDUSTRY = "Health care, medical"
GOOD_TITLE = "Theatre Nurse"
LONG_TEXT = ("We are seeking an experienced theatre nurse to support safe perioperative care in a busy surgical unit. "
             "Key responsibilities: preoperative assessment, scrub and circulating duties, instrument counts, infection "
             "prevention and documentation. Requirements: BNSc or RN/RM, valid practising licence, three years of theatre "
             "experience, BLS certification and good teamwork. The hospital offers training and a structured career path.")
TEMPLATE_TEXT = ("Requirements: candidates must possess a recognised degree in the relevant field with registration of the "
                 "professional council, NYSC discharge or exemption certificate and computer literacy. Salary grade CONHESS 07. "
                 "Applicants must apply online on the recruitment portal of the institution with scanned credentials.")


# --- Fuzu (browser collection on the Mac; parsing tested on synthetic jobs) ---------------------------------------
def _fuzu_job(i, title, text, *, company="Example Care Network", industry=None, start=None, days=30, **extra):
    from datetime import datetime, timedelta, timezone
    start = start or datetime.now(timezone.utc) - timedelta(days=2)
    job = {
        "id": i, "title": title, "description": f"<p>{text}</p>", "company_name": company,
        "hide_employer_name": False, "expired": False, "path": f"/nigeria/jobs/job-{i}",
        "location": "Port Harcourt, Nigeria", "geonames": [{"name": "Port Harcourt"}],
        "campaign_start_date": int(start.timestamp()), "campaign_end_date": int((start + timedelta(days=days)).timestamp()),
        "industry": industry or INDUSTRY, "job_type": "Full time", "permanent_position": "permanent",
        "workplace_type": "onsite", "salary_min": 0, "salary_max": 0, "salary_info": "",
        "requirements": {"education": "Bachelor's degree", "work_experience": "0 months", "languages": ["English"]},
        "external_fields": {"external_url": "https://careers.example.org/1"},
    }
    job.update(extra)
    return job


def test_fuzu_filters_and_payload(monkeypatch, tmp_path):
    from sources import fuzu

    long_text = LONG_TEXT + " Contact hr@example.org or +234 803 123 4567."
    jobs = [
        _fuzu_job(1, GOOD_TITLE, long_text),
        _fuzu_job(2, GOOD_TITLE + " II", "Too short to be a full advert."),
        _fuzu_job(3, GOOD_TITLE + " III", LONG_TEXT, hide_employer_name=True),
        _fuzu_job(4, GOOD_TITLE + " IV", LONG_TEXT, expired=True),
        _fuzu_job(5, GOOD_TITLE + " V", LONG_TEXT, days=3),  # short Fuzu campaign: no closing date published
    ] + [_fuzu_job(10 + k, f"{GOOD_TITLE} ({s})", TEMPLATE_TEXT, company="Federal College Example")
         for k, s in enumerate(("A", "B", "C"))]
    src = tmp_path / "fuzu.json"
    src.write_text(json.dumps(jobs), encoding="utf-8")
    monkeypatch.setenv("FUZU_FROM", str(src))
    scraper = fuzu.FuzuScraper()
    out = scraper.fetch()
    assert scraper.last_listings_complete is False  # a saved file never expires the others
    assert [j.source_id for j in out] == ["fuzu-1", "fuzu-5"]
    job = out[0]
    assert job.application_url == "https://www.fuzu.com/nigeria/jobs/job-1" and job.source == "fuzu"
    assert job.location_district == "Rivers" and job.location_concelho == "Port Harcourt"
    assert "@" not in job.description and "803 123" not in job.description
    assert "Education: Bachelor's degree" in job.description and "0 months" not in job.description
    assert job.expires_at and out[1].expires_at is None
    assert job.contract_type == "Permanent"


def test_fuzu_page_info_from_html():
    from sources import fuzu

    html = '<script>window.__S={"x":1,"page_info":{"jobs":[{"id":7}],"total_count":1,"active_count":1}};</script>'
    info = fuzu.page_info_from_html(html)
    assert info["active_count"] == 1 and info["jobs"][0]["id"] == 7
    assert fuzu.page_path("medical-health", 2).endswith("path=/nigeria/job/medical-health&filters[country_id]=165&page=2")


def test_fuzu_collect_stops_at_closed_jobs(monkeypatch):
    from common import brave_cdp
    from sources import fuzu

    monkeypatch.setattr(brave_cdp, "human_pause", lambda *a, **k: None)
    pages = {1: [{"id": 1, "expired": False}, {"id": 2, "expired": False}], 2: [{"id": 3, "expired": True}]}
    calls = []

    class FakeSession:
        def open(self, url):
            calls.append(url)

        def get_json(self, path):
            page = int(path.rsplit("=", 1)[1])
            calls.append(page)
            return {"page_info": {"jobs": pages.get(page, []), "active_count": 2}}

    jobs, complete = fuzu.collect(FakeSession(), "x")
    assert [j["id"] for j in jobs] == [1, 2] and complete is True and calls[1:] == [1, 2]


# --- SFH (Zoho Recruit) --------------------------------------------------------------------------
def test_sfh():
    from datetime import date
    jobs = sfh.parse_jobs(read("sfh_careers.html"), today=date(2026, 12, 15))
    titles = [j.title for j in jobs]
    assert len(jobs) == 5 and "Senior Officer, Treasury Services" not in titles and "Strategic Communications Specialist" not in titles
    assert "Technical Expert, Prevention Care & Treatment (PCT)" in titles
    assert all(j.sector == "ngo" and j.expires_at is None and len(j.description) > 1000 for j in jobs)
    assert all(j.published_at >= "2026-12-12" and j.application_url.startswith("https://sfhnigeria.zohorecruit.com/jobs/Careers/") for j in jobs)
    assert len({j.source_id for j in jobs}) == 5 and all(no_contacts(j.description) for j in jobs)
    one = next(j for j in jobs if j.title.startswith("Technical Expert"))
    assert one.location_district == "Federal Capital Territory"
    multi = next(j for j in jobs if "Case Management" in j.title)
    assert multi.location_district == "Nigeria" and multi.location_concelho is None
    # old posts are dropped
    assert sfh.parse_jobs(read("sfh_careers.html"), today=date(2027, 3, 1)) == []


def test_sfh_programme_leadership_titles():
    for title in ("State Team Lead", "Programme Manager", "Technical Adviser, Programme"):
        assert sfh.is_health_title(title), title
    for title in ("Technical Adviser, Finance", "Senior Technical Officer, M & E", "Technical Adviser, Logistics & Commodities",
                  "SBC Specialist", "Senior Officer, Treasury Services", "Programme Manager, Finance"):
        assert not sfh.is_health_title(title), title


# --- EHA Clinics (Odoo) --------------------------------------------------------------------------
def test_eha_clinics():
    entries = eha_clinics.parse_list(read("eha_jobs.html"), "https://erp.eha.ng")
    assert len(entries) == 12
    health = [e for e in entries if eha_clinics.is_health(e["title"])]
    assert len(health) == 7 and all("Supply Chain" not in e["title"] for e in health)
    entry = next(e for e in entries if e["url"].endswith("pharmacist-kano-602"))
    assert entry["published_at"] == "2026-12-15"
    job = eha_clinics.parse_detail(read("eha_job_pharmacist-kano-602.html"), entry, eha_clinics.TENANTS[0])
    assert job.title == "Pharmacist- Kano" and job.profession == "Pharmacy" and job.location_district == "Kano"
    assert job.sector == "private" and "REMUNERATION" in job.description and "NGN 249,140" in job.description
    assert len(job.description) > 1000 and no_contacts(job.description)
    assert job.application_url == "https://erp.eha.ng/jobs/detail/pharmacist-kano-602"
    abuja = eha_clinics.parse_detail(read("eha_job_medical-doctor-abuja-549.html"),
                                     {"url": "https://erp.eha.ng/jobs/detail/medical-doctor-abuja-549", "title": "Medical Doctor - Abuja", "published_at": None},
                                     eha_clinics.TENANTS[0])
    assert abuja.location_district == "Federal Capital Territory" and abuja.profession == "Doctors"  # cover address says Kano


# --- Oracle HCM (IOM) ----------------------------------------------------------------------------
def test_oracle_hcm():
    listing = oracle_hcm.parse_list(json.loads(read("oracle_iom_list.json")))
    assert [r["Id"] for r in listing] == ["24430"]
    assert oracle_hcm.is_health_title(listing[0]["Title"]) and not oracle_hcm.is_health_title("National Position: Driver, Abuja")
    detail = json.loads(read("oracle_iom_detail_24430.json"))["items"][0]
    job = oracle_hcm.parse_detail(detail, listing[0], oracle_hcm.TENANTS[0])
    assert job.profession == "Doctors" and job.location_district == "Federal Capital Territory"
    assert job.expires_at == "2026-12-18" and job.published_at == "2026-12-15" and len(job.description) > 1000
    assert job.application_url.endswith("/sites/CX_1001/job/24430") and no_contacts(job.description)


# --- CHAI (iCIMS, same template as Jhpiego) ------------------------------------------------------
def test_chai():
    job = chai.to_chai(jhpiego.parse_job(read("chai_job_15760.html"), "https://careers-chai.icims.com/jobs/15760/program-manager%2c-maternal-health/job"))
    assert job.title == "Program Manager, Maternal Health" and job.source == "chai" and job.source_id == "chai-15760"
    assert job.company.startswith("Clinton Health Access") and job.sector == "ngo" and job.expires_at is None
    assert job.published_at == "2026-10-20" and len(job.description) > 1000 and no_contacts(job.description)
    assert chai.is_health_title("Associate, HIV Prevention") and not chai.is_health_title("Procurement Manager")
    assert not chai.is_health_title("Manager, AI Transformation")
