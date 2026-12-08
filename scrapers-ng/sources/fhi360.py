"""FHI 360, Nigeria health posts: Workday JSON (NGO). Host fhi.wd1.myworkdayjobs.com (NOT `fhi360`), site FHI_360_External_Career_Portal.

robots.txt (08/12/2026): `Sitemap: .../siteMap.xml`, `Allow: /FHI_360_External_Career_Portal/`, `Disallow: /refreshFacet/`.
The sitemap answers 200 (37 posts, 2 in Nigeria) but the JSON API and the job pages answer our honest bot
User-Agent with a Cloudflare managed challenge (HTTP 429): the sitemap has no description or dates, so nothing
publishable can be built without bypassing the challenge.
STATUS: DISABLED (see sources/_workday.py). Admin/programme roles are kept when the description is about health programmes.
"""
from __future__ import annotations

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from sources._workday import fetch_workday


class Fhi360Scraper(BaseScraper):
    slug = "fhi360"
    name = "FHI 360"

    def fetch(self) -> list[JobPayload]:
        client = HttpClient()
        self.last_listings_complete = False
        try:
            jobs, complete = fetch_workday(client, host="fhi.wd1.myworkdayjobs.com", tenant="fhi", site="FHI_360_External_Career_Portal",
                                           source=self.slug, company="FHI 360")
            self.last_listings_complete = complete
            return jobs
        finally:
            client.close()
