#!/usr/bin/env bash
# Cron helper — só BR. Nunca aponta para o ingest PT.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

export PATH="/usr/local/bin:/usr/bin:/bin:${HOME}/.local/bin:${PATH:-}"
export INGEST_BASE_URL="${INGEST_BASE_URL:-http://127.0.0.1:3011}"

# Token + Resend: preferir env do sistema / ficheiro da app BR
if [[ -f /var/www/vagasaudebr/.env.production ]]; then
  # shellcheck disable=SC1091
  set -a
  # shellcheck source=/dev/null
  source /var/www/vagasaudebr/.env.production
  set +a
fi

if [[ -d "$ROOT/.venv" ]]; then
  # shellcheck source=/dev/null
  source "$ROOT/.venv/bin/activate"
fi

# Einstein + Fleury / vagas.com.br: CF 1005 no ASN Hetzner — skip em --source all
# (run.py SKIP_SOURCES=einstein,fleury). Ingest off-VPS: run-vagas-com-off-vps.sh
export SKIP_SOURCES="${SKIP_SOURCES:-einstein,fleury,oncoclinicas,trasmontano,saude_da_familia}"

# Caches de detalhe (Gupy/Pandapé) na pasta de dados: sobrevivem a deploys dos scrapers.
export GUPY_DETAIL_CACHE="${GUPY_DETAIL_CACHE:-/var/www/vagasaudebr/data/gupy_details.json}"
export PANDAPE_DETAIL_CACHE="${PANDAPE_DETAIL_CACHE:-/var/www/vagasaudebr/data/pandape_details.json}"

# Corre os scrapers. Falha parcial não deve abortar o digest.
scrape_rc=0
python3 "$ROOT/run.py" --source all || scrape_rc=$?
if [[ "$scrape_rc" -ne 0 ]]; then
  echo "[run-scrapers-br] run.py terminou com rc=$scrape_rc (falha parcial); a continuar para o digest."
fi

# Fontes avariadas (últimas 4 execuções com 0 vagas ou erro): log + email se ALERTS_TO.
HEALTH_IGNORE="${HEALTH_IGNORE:-einstein,fleury,oncoclinicas,trasmontano,saude_da_familia}" python3 "$ROOT/tools/scraper_health.py" /var/www/vagasaudebr/data/scraper-runs.json || true

# Integridade do jobs.json (incidente BR 2026-10-27): slugs desaparecidos, quedas, 404.
python3 "$ROOT/tools/jobs_integrity.py" /var/www/vagasaudebr/data http://127.0.0.1:3011 /vagas/ || true

# Google Indexing API: vagas novas/removidas (só se a chave da conta de serviço existir).
# Chave do projeto Google Cloud próprio do BR (quota de 200/dia só para o BR). Enquanto
# o ficheiro não existir, o BR não envia pedidos: a chave antiga é agora exclusiva do PT.
INDEXING_KEY="${GOOGLE_INDEXING_KEY:-/home/portal/.config/vagasaude/indexing-key-br.json}"
if [[ -f "$INDEXING_KEY" && -x /home/portal/.venvs/indexing/bin/python ]]; then
  GOOGLE_INDEXING_KEY="$INDEXING_KEY" INDEXING_DAILY_QUOTA="${INDEXING_DAILY_QUOTA:-200}" /home/portal/.venvs/indexing/bin/python "$ROOT/tools/indexing_notify.py" \
    --sitemap http://127.0.0.1:3011/sitemap/jobs.xml \
    --state /var/www/vagasaudebr/data/indexing-state.json || true
fi

# IndexNow (Bing e, por arrasto, o ChatGPT) — só BR: vagas novas/removidas do sitemap desde a última
# execução. A chave pública está em https://vagasaude.com.br/<chave>.txt (apps/web-br/public).
python3 "$ROOT/tools/indexnow_notify.py" \
  --sitemap http://127.0.0.1:3011/sitemap/jobs-meta.json \
  --state /var/www/vagasaudebr/data/indexnow-state.json \
  --extra-state /var/www/vagasaudebr/data/indexnow-pages-state.json \
  --extra-sitemap http://127.0.0.1:3011/sitemap/pages.xml \
  --extra-sitemap http://127.0.0.1:3011/sitemap/categories.xml \
  --extra-sitemap http://127.0.0.1:3011/sitemap/landings.xml \
  --extra-sitemap http://127.0.0.1:3011/sitemap/empresas.xml \
  --extra-sitemap http://127.0.0.1:3011/sitemap/salarios.xml \
  --extra-sitemap http://127.0.0.1:3011/sitemap/concursos.xml \
  --extra-sitemap http://127.0.0.1:3011/sitemap/noticias.xml || true

# Envia digest de novas vagas aos subscritores BR (se Resend estiver configurado).
if [[ -n "${RESEND_API_KEY:-}" && -n "${SCRAPER_API_TOKEN:-}" ]]; then
  curl -sS -X POST "http://127.0.0.1:3011/api/alerts/digest" \
    -H "Authorization: Bearer ${SCRAPER_API_TOKEN}" \
    -H "Content-Type: application/json" \
    || true
  echo
fi

# Cache Cloudflare de 6 h (2026-11-16): limpar a cache 11 min depois do fim desta execução, em fundo
# (ver /var/www/vagasaude/cf_purge_later.sh). Sem isto, listagens e vagas ficavam até 6 h desatualizadas.
nohup /var/www/vagasaude/cf_purge_later.sh d7a19a81de0b4dade9438b4a503fddd3 >> /var/www/vagasaudebr/logs/cf-purge.log 2>&1 &
