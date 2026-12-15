# MedJobs Nigeria scrapers (medjobs.ng)

Python scrapers for the English healthcare jobs portal for Nigeria. Framework copied from `scrapers-it`
(`common/`, `run.py`, `run-scrapers.sh`, `tools/`). Every source is in `sources/<name>.py` and registered in
`sources/__init__.py` (`SCRAPERS`, key = slug).

## Run

```bash
cd scrapers-ng
python3 -m pip install -r requirements.txt pytest
python3 -m pytest tests -q                                   # offline, uses tests/fixtures
python3 run.py --source nohil --dry-run                      # fetch + print, nothing sent
python3 run.py --source all --dry-run --dump /tmp/ng-dump    # writes /tmp/ng-dump/<slug>.json (no API call)
INGEST_BASE_URL=http://127.0.0.1:3018 SCRAPER_API_TOKEN=... python3 run.py --source all   # real ingest
```

`INGEST_BASE_URL` has no default. Jobs go to `POST /api/ingest`; sources with `kind = "notices"` (FCC) go to
`POST /api/recruitment/ingest`. `run-scrapers.sh` is the server cron helper (`/var/www/medjobs`, port 3018): not installed yet.

## Rules (all sources)

- Read the host `robots.txt` before fetching any path: `common/robots.py` (`RobotsGuard`) does it at run time, with
  wildcard support and fail-closed behaviour; the result and date are recorded in each source docstring.
- Honest User-Agent (`MedJobsNigeriaBot/1.0`), >= 2 s between requests (Kelina: 10 s, its Crawl-delay).
- No login, no WAF/challenge bypass, no proxies, no form submissions, no personal data: e-mails and phone numbers are
  stripped (`common/sanitize.py`); apply URLs are official pages, never e-mail addresses.
- Dates only when the source states them: `expires_at` is empty otherwise; relative deadlines never become exact dates.
- Empty-run guard: a source returning 0 items is never sent to the ingest API (it would expire existing jobs); the run
  is only reported. Sources that may return a partial batch set `last_listings_complete = False` (no soft-expire).
- `sector`: `public` | `private` | `ngo`. Classification tables live in `common/normalize.py`; the web app's TypeScript
  copy is generated from that file (`apps/web-ng/scripts/gen-ng-geo.py`).

## Status (08/12/2026)

Active: jhpiego, reliefweb, nohil, kelina, lily-hospitals, garki-hospital, cedarcrest, fcc-recruitment (notices).
Disabled (`DISABLED_SCRAPERS`): irc, fhi360 (Workday behind a Cloudflare managed challenge for our bot UA).
Run from the Mac only (`run-off-vps.sh <source>`, SSH tunnel to the local API; LaunchAgent `ng.medjobs.offvps`):
fuzu (09/12/2026, with Fuzu's permission; Cloudflare challenges the server, so it is read in a real Brave window via
`common/brave_cdp.py`, at a person's pace, stopping at the first challenge). Needs `websocket-client` in the Mac venv.

New direct-employer sources (15/12/2026, branch ng/fontes-20261215): sfh (Zoho Recruit), eha-clinics (Odoo /jobs), oracle-hcm-ng
(IOM, UNFPA, NRC, Save the Children: Oracle Recruiting REST), chai (iCIMS; the first run reads every detail page, ~3 min,
set CHAI_CACHE to a JSON file path to skip non-Nigeria posts afterwards).
