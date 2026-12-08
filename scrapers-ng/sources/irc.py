"""International Rescue Committee (IRC), Nigeria health posts: Workday JSON (NGO).

API: POST https://theirc.wd1.myworkdayjobs.com/wday/cxs/theirc/External_Careers/jobs (searchText "Nigeria",
limit 20 / offset) + detail JSON per job. Apply URL = the Workday job page.
robots.txt (08/12/2026): `Allow: /External_Careers/`, `Disallow: /refreshFacet/` (readable on one of three tries;
the other tries got a Cloudflare challenge).
STATUS: DISABLED. The JSON API (and the sitemap) answer our honest bot User-Agent with a Cloudflare managed
challenge (HTTP 429 "Security Check"); no bypass is attempted. See sources/_workday.py.
"""
from __future__ import annotations

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from sources._workday import fetch_workday


class IrcScraper(BaseScraper):
    slug = "irc"
    name = "International Rescue Committee"

    def fetch(self) -> list[JobPayload]:
        client = HttpClient()
        self.last_listings_complete = False
        try:
            jobs, complete = fetch_workday(client, host="theirc.wd1.myworkdayjobs.com", tenant="theirc", site="External_Careers",
                                           source=self.slug, company="International Rescue Committee")
            self.last_listings_complete = complete
            return jobs
        finally:
            client.close()
