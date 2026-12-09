"""Jobberman parsing, filter and crawl, on synthetic pages in Jobberman's format (no network)."""
import json

JB_INDUSTRY = "Healthcare"
JB_CATEGORY = "Medical & Pharmaceutical"
JB_GOOD_TITLE = "Staff Nurse"
JB_GOOD_COMPANY = "Example Specialist Hospital"
JB_SUMMARY = "Our specialist hospital in Owerri needs a registered nurse for the adult ward, working shifts with the clinical team."
JB_DESC = "<p>" + " ".join(["The successful candidate will work with a committed team, follow agreed procedures, keep accurate records and take part in regular training and supervision."] * 6) + "</p>"


# --- Jobberman (server crawl; synthetic pages in Jobberman's format) ------------------------------------------------
def _jb_detail(job_id, title, company, state, summary, desc, posted="2026-12-07", valid="2027-02-05", industry=JB_INDUSTRY):
    graph = {"@graph": [
        {"@type": "JobPosting", "@id": f"https://www.jobberman.com/#/schema/JobPosting/listing-{job_id}", "title": title,
         "description": desc, "datePosted": f"{posted}T00:00:00.000000Z", "validThrough": f"{valid}T00:00:00.000000Z",
         "industry": industry, "occupationalCategory": JB_CATEGORY, "employmentType": ["FULL_TIME", "VOLUNTEER"],
         "baseSalary": {"@type": "MonetaryAmount", "currency": "NGN", "value": {"minValue": 150000, "maxValue": 250000, "unitText": "MONTH"}},
         "educationRequirements": {"@id": "https://www.jobberman.com/#/schema/EducationalOccupationalCredential/HND"},
         "qualifications": "Senior level", "experienceRequirements": {"monthsOfExperience": 60},
         "jobLocation": {"@id": f"https://www.jobberman.com/#/schema/Place/location-{job_id}"},
         "hiringOrganization": {"@id": f"https://www.jobberman.com/#/schema/Organization/agency-{job_id}"}},
        {"@type": "Organization", "@id": f"https://www.jobberman.com/#/schema/Organization/agency-{job_id}", "name": company},
        {"@type": "Place", "@id": f"https://www.jobberman.com/#/schema/Place/location-{job_id}",
         "address": {"@id": f"https://www.jobberman.com/#/schema/PostalAddress/{job_id}"}},
        {"@type": "PostalAddress", "@id": f"https://www.jobberman.com/#/schema/PostalAddress/{job_id}", "streetAddress": state,
         "addressLocality": "Nigeria", "addressRegion": "Marina"},
    ]}
    return (f'<html><head><script type="application/ld+json">{json.dumps(graph)}</script></head><body>'
            f'<div class="mt-6"><h3>Job summary</h3><p>{summary}</p></div><p>Job is no longer available</p></body></html>')


def _jb_listing(slugs):
    cards = "".join(f'<a href="https://www.jobberman.com/listings/{s}">{s.rsplit("-", 1)[0].replace("-", " ").title()}</a>'
                    f'<a href="https://www.jobberman.com/listings/{s}">again</a>' for s in slugs)
    return f"<html><body>{cards}</body></html>"


def test_jobberman_parse_and_payload():
    from sources import _jobberman_core as core, jobberman

    cards = core.parse_listing(_jb_listing(["good-job-ab12cd", "other-job-ef34gh"]))
    assert [c["slug"] for c in cards] == ["good-job-ab12cd", "other-job-ef34gh"]
    url = "https://www.jobberman.com/listings/good-job-ab12cd"
    raw = core.parse_detail(_jb_detail(1283418, JB_GOOD_TITLE, JB_GOOD_COMPANY, "Imo", JB_SUMMARY,
                                       JB_DESC + " Send your CV to jobs@example.com or call 08031234567."), url)
    assert raw["id"] == "1283418" and raw["state"] == "Imo" and raw["company"] == JB_GOOD_COMPANY
    assert raw["education"] == "HND" and raw["months_experience"] == 60 and raw["employment_type"] == "FULL_TIME"
    assert jobberman.accept(raw)
    job = jobberman.to_payload(raw)
    assert job.source_id == "jobberman-1283418" and job.application_url == url
    assert job.location_district == "Imo" and job.expires_at == "2027-02-05"
    assert job.salary == "NGN 150,000-250,000 per month"
    assert "@" not in job.description and "08031234567" not in job.description
    assert job.description.startswith(JB_SUMMARY[:30]) and "Experience: 5 years" in job.description
    assert core.parse_detail("<html><body>Job is no longer available</body></html>", url) is None
    short = core.parse_detail(_jb_detail(2, JB_GOOD_TITLE, JB_GOOD_COMPANY, "Lagos", "Short.", "<p>Too short.</p>"), url)
    assert not jobberman.accept(short)
    assert not jobberman.accept(dict(raw, title="Sales Executive"))
    assert jobberman.to_payload(dict(raw, employment_type=["PART_TIME"])).contract_type == "Part-time"  # old cache entries
    outsourced = dict(raw, company="Jobberman (Outsourcing)")
    assert not jobberman.accept(outsourced)


def test_jobberman_crawl_cache_and_robots_pages():
    from datetime import datetime, timezone
    from sources import _jobberman_core as core

    now = datetime(2026, 12, 9, tzinfo=timezone.utc)
    pages = {core.category_url("cat", 1): _jb_listing(["a-job-aaaaaa", "b-job-bbbbbb"]),
             core.category_url("cat", 2): _jb_listing(["a-job-aaaaaa"])}  # nothing new: stop
    detail = _jb_detail(11, JB_GOOD_TITLE, JB_GOOD_COMPANY, "Lagos", JB_SUMMARY, JB_DESC)
    calls = []

    def get(url):
        calls.append(url)
        if url in pages:
            return 200, url, pages[url]
        if url.endswith(("b-job-bbbbbb", "gone-zzzzzz")):
            return 404, url, ""
        if "/listings/" in url:
            return 200, url, detail
        return 404, url, ""

    old = {"99": {"raw": {"id": "99", "url": "https://www.jobberman.com/listings/gone-zzzzzz", "date_posted": "2026-12-01",
                          "valid_through": "2027-01-30"}, "last_checked": "2026-12-01"}}
    cache, stats = core.crawl(get, ["cat"], old, now)
    assert set(cache) == {"11"} and stats["dropped"] == 1 and stats["new"] == 2
    assert core.category_url("cat", 3) not in calls and "?page=1" not in core.category_url("cat", 1)
    assert core.category_url("cat", 10).endswith("?page=10")
    expired = {"5": {"raw": {"id": "5", "url": "u", "date_posted": "2026-09-01", "valid_through": "2026-10-01"}}}
    assert core.crawl(lambda u: (404, u, ""), [], expired, now)[0] == {}
