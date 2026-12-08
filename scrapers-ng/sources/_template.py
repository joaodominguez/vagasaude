"""Template for a Nigerian scraper (not registered in SCRAPERS).

Contract: `fetch()` returns a list of JobPayload that run.py sends to
POST {INGEST_BASE_URL}/api/ingest. Required fields in the app: title, company,
location_district (state, see normalize.guess_district), application_url and
source_id. `sector`: public | private | ngo. `location_concelho` holds the
city/town (or None). Sources that publish aggregated adverts (not single jobs)
use `kind = "notices"` and `fetch_notices()` instead (see fcc_recruitment.py).

Before scraping a source: read robots.txt for EVERY host/path and record the result
and the date in the module docstring; use the User-Agent of common/http.py; keep at
least 2 s between requests to the same host. No login, no WAF bypass, no proxies, no
form submissions, no personal data. Keep parsing separate from HTTP so tests can use
saved fixtures (tests/fixtures).
"""
from __future__ import annotations

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from common.normalize import (
    guess_contract,
    guess_district,
    guess_profession,
    html_to_text,
)


class ExampleScraper(BaseScraper):
    slug = "example"
    name = "Example source"

    def fetch(self) -> list[JobPayload]:
        client = HttpClient()
        jobs: list[JobPayload] = []
        try:
            # Example with an API / JSON-LD:
            # data = client.get_json("https://example.org/jobs.json")
            # for item in data["items"]:
            #     jobs.append(JobPayload(
            #         title=item["title"],
            #         company="Employer",
            #         location_district=guess_district(item.get("city"), item.get("state")),
            #         location_concelho=item.get("city"),
            #         profession=guess_profession(item["title"]),
            #         specialty=None,
            #         sector="private",
            #         contract_type=guess_contract(item.get("employmentType")),
            #         description=html_to_text(item.get("description")),
            #         requirements=None,
            #         salary=None,
            #         application_url=item["url"],
            #         source=self.slug,
            #         source_id=str(item["id"]),
            #         published_at=item.get("datePosted"),
            #     ))
            pass
        finally:
            client.close()
        return jobs
