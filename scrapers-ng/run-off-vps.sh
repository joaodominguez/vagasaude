#!/usr/bin/env bash
# Runs the sources the server cannot reach from this Mac, ingesting through an SSH tunnel to the local API of the server.
# Used by: fuzu (Cloudflare challenge on the server; permission from Fuzu 09/12/2026). Scheduled on the Mac by ~/Library/LaunchAgents/ng.medjobs.offvps.plist (08:20, 19:20).
#
# Usage: ./run-off-vps.sh [--dry-run] source1 [source2 ...]
# Requirements: venv ~/Localhost/vagasaude/.venv-scrapers, ~/.config/medjobs/scraper.env with SCRAPER_API_TOKEN=... (chmod 600).
set -uo pipefail
DRY=""
if [[ "${1:-}" == "--dry-run" ]]; then DRY="--dry-run"; shift; fi
[[ $# -ge 1 ]] || { echo "usage: $0 [--dry-run] source..."; exit 2; }
ROOT="$(cd "$(dirname "$0")" && pwd)"
PY="${SCRAPERS_PYTHON:-$HOME/Localhost/vagasaude/.venv-scrapers/bin/python}"
ENV_FILE="$HOME/.config/medjobs/scraper.env"
if [[ -z "$DRY" ]]; then
  [[ -f "$ENV_FILE" ]] || { echo "missing $ENV_FILE"; exit 2; }
  set -a; source "$ENV_FILE"; set +a
  : "${VPS:?set VPS=user@host (the tunnel target; never hard-coded here)}"
  LOCAL=39018
  ssh -f -N -o ExitOnForwardFailure=yes -L "$LOCAL:127.0.0.1:3018" "$VPS"
  export INGEST_BASE_URL="http://127.0.0.1:$LOCAL"
fi
cd "$ROOT"
rc=0
for s in "$@"; do "$PY" run.py --source "$s" $DRY || rc=1; done
[[ -z "$DRY" ]] && pkill -f "ssh -f -N -o ExitOnForwardFailure=yes -L $LOCAL:" || true
exit $rc
