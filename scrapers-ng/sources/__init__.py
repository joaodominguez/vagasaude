"""Registry of the MedJobs Nigeria scrapers (medjobs.ng, English, en-NG).

To add a source:
  1. copy sources/_template.py and implement `fetch()` (jobs) or `fetch_notices()` (kind = "notices");
  2. read the host's robots.txt first and record the result and the date in the module docstring;
  3. import it here and register it in SCRAPERS (key = `slug`);
  4. add the matching entry in apps/web-ng/src/lib/sources.ts.

Sector values: public | private | ngo. Sources of kind "notices" (aggregated recruitment adverts) are sent to
/api/recruitment/ingest instead of /api/ingest. Every scraper must go through common.robots (robots guard) and
HttpClient (User-Agent + >= 2 s between requests).

DISABLED_SCRAPERS holds sources that are implemented but cannot run today (Cloudflare challenge against our
honest User-Agent); they are not run by `--source all`.
"""
from .cedarcrest import CedarcrestScraper
from .chai import ChaiScraper
from .eha_clinics import EhaClinicsScraper
from .fcc_recruitment import FccRecruitmentScraper
from .fhi360 import Fhi360Scraper
from .fuzu import FuzuScraper
from .garki import GarkiScraper
from .irc import IrcScraper
from .jhpiego import JhpiegoScraper
from .jobberman import JobbermanScraper
from .kelina import KelinaScraper
from .lily import LilyScraper
from .myjobmag import MyJobMagScraper
from .nohil import NohilScraper
from .oracle_hcm import OracleHcmScraper
from .reliefweb import ReliefWebScraper
from .sfh import SfhScraper

SCRAPERS: dict = {
    scraper.slug: scraper
    for scraper in (
        JhpiegoScraper, ReliefWebScraper,
        NohilScraper, KelinaScraper, LilyScraper, GarkiScraper, CedarcrestScraper,
        FccRecruitmentScraper, MyJobMagScraper, JobbermanScraper,
        SfhScraper, EhaClinicsScraper, OracleHcmScraper, ChaiScraper,
    )
}

# Implemented, tested on synthetic fixtures, but blocked by a Cloudflare challenge (08/12/2026): see sources/_workday.py.
# Fuzu (permission given to the owner 09/12/2026): Cloudflare challenges the server, so it runs only from the Mac in a
# real Brave window (run-off-vps.sh fuzu, LaunchAgent ng.medjobs.offvps); `--source all` on the server skips it.
DISABLED_SCRAPERS: dict = {scraper.slug: scraper for scraper in (IrcScraper, Fhi360Scraper, FuzuScraper)}
