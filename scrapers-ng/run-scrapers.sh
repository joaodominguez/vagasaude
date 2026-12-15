#!/usr/bin/env bash
# Cron helper for MedJobs Nigeria only (/var/www/medjobs, app on 127.0.0.1:3018).
# Never point it at another market's ingest (PT 3010, BR 3011, ES 3012, IT 3014, ...).
# NOT installed anywhere yet: the lead deploys it.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

export PATH="/usr/local/bin:/usr/bin:/bin:${HOME}/.local/bin:${PATH:-}"
APP_DIR="${APP_DIR:-/var/www/medjobs}"
DATA_DIR="${DATA_DIR:-$APP_DIR/data}"

# Token (and optional email settings): env file of the NG app.
if [[ -f "$APP_DIR/.env.production" ]]; then
  set -a
  # shellcheck source=/dev/null
  source "$APP_DIR/.env.production"
  set +a
fi
# Jhpiego: remember the non-Nigeria posts of the global sitemap (saves ~60 requests per run).
export JHPIEGO_CACHE="${JHPIEGO_CACHE:-$DATA_DIR/jhpiego-cache.json}"
export MYJOBMAG_CACHE="${MYJOBMAG_CACHE:-$DATA_DIR/myjobmag-cache.json}"
export CHAI_CACHE="${CHAI_CACHE:-$DATA_DIR/chai-cache.json}"
# Jobberman: job pages already read (the crawl only opens new ones; see sources/_jobberman_core.py).
export JOBBERMAN_CACHE="${JOBBERMAN_CACHE:-$DATA_DIR/jobberman-cache.json}"
# SCRAPER_SOURCE=myjobmag: hourly run of the MyJobMag feed only (it keeps just the last ~3 hours of posts);
# health/integrity checks and the alerts digest stay on the full 6-hourly run.
SCRAPER_SOURCE="${SCRAPER_SOURCE:-all}"
# Set AFTER the .env (which may define PORT) so nothing overrides it.
export INGEST_BASE_URL="http://127.0.0.1:3018"

if [[ -d "$ROOT/.venv" ]]; then
  # shellcheck source=/dev/null
  source "$ROOT/.venv/bin/activate"
fi

# One failing source makes run.py exit with rc=1, but the good jobs were already sent.
# Sources that return 0 items are never ingested (empty-run guard in run.py).
scrape_rc=0
python3 "$ROOT/run.py" --source "$SCRAPER_SOURCE" || scrape_rc=$?
if [[ "$scrape_rc" -ne 0 ]]; then
  echo "[run-scrapers-ng] run.py finished with rc=$scrape_rc (partial error); continuing."
fi

# Broken sources (last 4 runs with 0 jobs or errors) + integrity of jobs.json.
if [[ "$SCRAPER_SOURCE" == "all" ]]; then
(
  export NEXT_PUBLIC_SITE_URL="${NEXT_PUBLIC_SITE_URL:-https://medjobs.ng}"
  # Sources where 0 open jobs is normal for days (small careers pages, IHVN-style boards).
  export HEALTH_ALLOW_EMPTY="${HEALTH_ALLOW_EMPTY:-lily-hospitals,nohil,cedarcrest,garki-hospital,fcc-recruitment,reliefweb,jhpiego,kelina,myjobmag,fuzu,jobberman,sfh,eha-clinics,oracle-hcm-ng,chai}"
  python3 "$ROOT/tools/scraper_health.py" "$DATA_DIR/scraper-runs.json"
  python3 "$ROOT/tools/jobs_integrity.py" "$DATA_DIR" http://127.0.0.1:3018 /jobs/ || true
) || true
fi

# Google Indexing API (own Google Cloud project medjobs-ng, 200 requests/day): only if the key and the venv exist.
INDEXING_KEY="${GOOGLE_INDEXING_KEY:-/home/portal/.config/vagasaude/indexing-key-ng.json}"
if [[ -f "$INDEXING_KEY" && -x /home/portal/.venvs/indexing/bin/python ]]; then
  GOOGLE_INDEXING_KEY="$INDEXING_KEY" INDEXING_DAILY_QUOTA="${INDEXING_DAILY_QUOTA:-200}" \
    /home/portal/.venvs/indexing/bin/python "$ROOT/tools/indexing_notify.py" \
    --sitemap http://127.0.0.1:3018/sitemap/jobs.xml \
    --state "$DATA_DIR/indexing-state.json" || true
fi

# IndexNow (Bing and, through it, ChatGPT search): jobs added/removed in the sitemap since the last run.
# Public key at https://medjobs.ng/<key>.txt (apps/web-ng/public). State: data/indexnow-state.json. Never blocking.
python3 "$ROOT/tools/indexnow_notify.py" \
  --sitemap http://127.0.0.1:3018/sitemap/jobs-meta.json \
  --state "$DATA_DIR/indexnow-state.json" || true

# Digest of new jobs to subscribers: only when alerts are switched on (ALERTS_ENABLED=1) and an email
# provider key is set (Emailit with EMAIL_PROVIDER=emailit, or Resend).
if [[ "$SCRAPER_SOURCE" == "all" && "${ALERTS_ENABLED:-}" == "1" && -n "${EMAILIT_API_KEY:-}${RESEND_API_KEY:-}" && -n "${SCRAPER_API_TOKEN:-}" ]]; then
  curl -sS -X POST "http://127.0.0.1:3018/api/alerts/digest" \
    -H "Authorization: Bearer ${SCRAPER_API_TOKEN}" \
    -H "Content-Type: application/json" \
    || true
  echo
fi
