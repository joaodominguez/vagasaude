# MedJobs Nigeria (apps/web-ng)

English (en-NG) healthcare jobs portal for **medjobs.ng**, forked from the Italian market app (`apps/web-it`).
Sister site: schooljobs.ng. Local only: nothing here has been pushed, deployed or connected to DNS, Cloudflare, the CMS or email.

```
cd apps/web-ng && npm install
DATA_DIR=/tmp/medjobs-data NEXT_PUBLIC_SITE_URL=http://localhost:3018 npm run dev -- -p 3018
npm run build && npm run lint
```

Production values (not installed anywhere): port 3018, data dir `/var/www/medjobs/data`, CMS tenant `medjobs-ng`,
contact `contact@medjobs.ng`. Packaging: `deploy/package-web-ng.sh` (keeps the ISR strip step). Scrapers: `scrapers-ng/` and its `run-scrapers.sh`.

## What was adapted

- Language en-NG, currency NGN, `addressCountry` NG, sectors Public / Private / NGO & International.
- Taxonomy: 13 professions (+ Other) and 36 states + FCT, generated from `scrapers-ng/common/normalize.py` by `scripts/gen-ng-geo.py` (re-run it after any change to the rules). The home map is generated from Natural Earth (public domain) by `scripts/gen-ng-map.py`.
- Routes: `/jobs`, `/jobs/today`, `/jobs/<profession>`, `/jobs/<state>`, `/jobs/<profession>/<state>`, `/recruitment`, `/recruitment/<slug>`, `/salaries`, `/news` (guides), `/employers`, `/data`, `/alerts`, `/saved`, legal pages, `/how-we-collect-jobs`.
- **Recruitment replaces concorsi.** An aggregated notice is an Article (never a JobPosting). Exercises come from `src/data/recruitment-seed.ts` merged with notices posted to `POST /api/recruitment/ingest` (stored in `DATA_DIR/recruitment.json`). A deadline stated as "six weeks" is shown as an estimate in the text only; there is no `validThrough` anywhere for it.
- JobPosting: `validThrough` is emitted only for an explicit employer deadline; with none it is omitted (the Italian "last seen + 7 days" rule was removed).
- `/salaries`: CONMESS 01 to 07 and CONHESS 01 to 15 from the NSIWC circulars (scanned PDFs, labelled as such), the N70,000 minimum wage (press), figures quoted in adverts, and the state of the JOHESU and NMA disputes. Each figure has a collapsible "Sources (n)" list; JSON-LD carries `citation` and `dateModified`. No allowances, no net-pay calculator, no blog figures.
- Five guides in `content/news/` (registration, housemanship and NYSC, salaries, federal recruitment and scams, NGOs).
- Legal: Truecode, Lda. as owner; NDPA 2023 / NDPC; `LEGAL_LAST_UPDATED` 8 December 2026; cookie banner is opt-in and only appears when `NEXT_PUBLIC_GA_MEASUREMENT_ID` is set (empty by default).
- Removed: zone carenti, concorsi hubs, Italian news, salary observatory, partner logos, score calculator.
- Brand: new "MedJobs.ng" mark and wordmark (live text); OG images redrawn.

## Alerts are off: `ALERTS_ENABLED=1`

Alert UI is hidden unless `ALERTS_ENABLED=1`. Without it `/alerts` shows "coming soon" (noindex), the header/home alert CTAs are hidden, and `POST /api/alerts` answers 503 `alerts_disabled`.
**The mailbox `alerts@medjobs.ng` and the contact mailbox `contact@medjobs.ng` do not exist yet.** `EMAIL_FROM` is `MedJobs Nigeria <alerts@medjobs.ng>`. The email provider is not configured (the Italian text named Resend; the pages now say "our email delivery provider").

## Scraper dry-runs (08/12/2026, robots.txt re-checked before each source)

| Source | Result |
|---|---|
| jhpiego | 71 sitemap posts, 7 jobs in Nigeria |
| reliefweb | page 1 only: 2 found, 1 kept (health, Nigeria) |
| nohil | 10 jobs (posted 16/11, closing 28/12/2026) |
| kelina | 21 jobs |
| lily-hospitals | 4 jobs |
| garki-hospital | 5 jobs |
| cedarcrest | 1 job |
| fcc-recruitment | 6 adverts, 3 health notices (UDUTH, OAUTHC, NAUTH) |
| irc | **0, disabled**: Cloudflare challenge (HTTP 429) against our honest UA |
| fhi360 | **0, disabled**: same challenge; sitemap has no descriptions or dates |

Total 49 jobs and 3 notices. The dumps were ingested into a local server (port 39317) and every listing, job page, state and profession page, `/recruitment`, `/salaries` and the sitemaps rendered. We did not bypass the challenge: IRC and FHI 360 need permission or an allow-listed UA from them. They are marked "paused" on `/how-we-collect-jobs`. Tests: 78 scraper tests pass (`~/Localhost/vagasaude/.venv-scrapers/bin/python -m pytest` in `scrapers-ng`).

## Pending

- Second visual check of the CONMESS 03 to 06 and CONHESS rows marked "Scan only" (the CONMESS 01, 02, 07 and CONHESS 06, 07, 10 rows were cross-checked).
- MDCN, MLSCN and NYSC sites blocked access, so the guides omit their fees and procedures; add them from a human fetch.
- GA4/GTM property, social accounts, mailboxes, email provider, Cloudflare and DNS, server install, `ALERTS_ENABLED`.
- Cron/systemd install for `run-scrapers.sh` (not installed anywhere).
- Allowance figures (call duty, hazard) are not published: no reliable source found.
- Legal wording needs a Nigerian adviser (see below).

## Decisions to confirm

1. Terms section 7 (applicable law) names no jurisdiction; privacy states the operator is established in Portugal and lists data subject rights in general NDPA terms. Review with a lawyer.
2. Privacy names Cloudflare and Google but only generic hosting and email providers; confirm they match the real setup.
3. OAUTHC advert figures (N7,684,304 and N3,782,702) are printed without a unit; we show them as "assumed annual".
4. The FCSC 2025 exercise is shown as closed because the portal shows recruitment as not open.
5. Employer pages keep a salary FAQ derived only from adverts that state a salary; remove it if derived medians are not wanted.
6. Jobs with no stated deadline have no `validThrough`.
7. Screenshots: `docs/ng/capturas/` (home, listing, job, recruitment, exercise, salaries, guide, state, profession, alerts; 390 px and 1366 px; light and dark).
