#!/usr/bin/env bash
# Packages the Next.js standalone build (apps/web-ng) for the VPS. NOT run anywhere yet: no deploy of medjobs.ng.
# Usage: ./deploy/package-web-ng.sh [output.tar.gz]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WEB="$ROOT/apps/web-ng"
SHA="$(git -C "$ROOT" rev-parse --short HEAD)"
OUT="${1:-/tmp/medjobs-$SHA.tar.gz}"
STAGE="$(mktemp -d)"

cleanup() { rm -rf "$STAGE"; }
trap cleanup EXIT

if [[ ! -d "$WEB/.next/standalone" || ! -d "$WEB/.next/static" ]]; then
  echo "Build missing. Run: (cd apps/web-ng && npm run build)" >&2
  exit 1
fi

cp -a "$WEB/.next/standalone/." "$STAGE/"
mkdir -p "$STAGE/.next/static"
# Important: copy the *contents* of static/ so .next/static/static is not created
cp -a "$WEB/.next/static/." "$STAGE/.next/static/"
cp -a "$WEB/public" "$STAGE/public"

if [[ -d "$STAGE/.next/static/static" ]]; then
  echo "ERROR: nested .next/static/static structure detected" >&2
  exit 1
fi

CSS_COUNT="$(find "$STAGE/.next/static" -name '*.css' | wc -l | tr -d ' ')"
if [[ "$CSS_COUNT" -lt 1 ]]; then
  echo "ERROR: no CSS in .next/static" >&2
  exit 1
fi

# The home page and listings are ISR and depend on DATA_DIR in production. A local build without
# jobs.json bakes the seed (3 demo jobs) into the HTML: strip it so the first request on the VPS
# regenerates from /var/www/medjobs/data. Same for the other static pages that depend on the data
# (recruitment hub, salaries, employers, data, today's jobs): otherwise they ship empty or stale until the first revalidate.
# The route code folders stay; only HTML/RSC/meta/segments are removed.
for page in index recruitment salaries employers data about jobs/today; do
  rm -f "$STAGE/.next/server/app/$page.html" \
    "$STAGE/.next/server/app/$page.rsc" \
    "$STAGE/.next/server/app/$page.meta"
  rm -rf "$STAGE/.next/server/app/$page.segments" 2>/dev/null || true
done

# Strip all ISR prerenders from the build (made on the Mac, without the VPS data) and ._ files; otherwise the
# first version served has no jobs ("0 jobs" on the home page). Fails if the pre-generated home page stays in the package.
# Routes with params and dynamicParams=false are kept (they would answer 404 without a prerender).
python3 "$(dirname "$0")/strip-isr.py" "$STAGE"
COPYFILE_DISABLE=1 tar --no-xattrs -C "$STAGE" -czf "$OUT" .
echo "OK $OUT (css=$CSS_COUNT, data prerenders stripped: index recruitment salaries employers data about jobs/today + all ISR via strip-isr.py)"
