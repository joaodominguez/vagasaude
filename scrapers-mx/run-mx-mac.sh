#!/usr/bin/env bash
# Recolha automática da Empleo Salud MX no Mac (14/12/2026). Todas as fontes MX só correm no Mac:
# as contas Pandapé (lm-polanco, axa-keralty, medica-sur) dão 403 ao pedido normal e usam o Brave do Mac
# (common/brave.py: sem janela visível, >=3 s entre páginas, para em qualquer desafio/login, nunca o contorna).
# Ingere na app MX do VPS (127.0.0.1:3021) por túnel SSH, sem passar pelo Cloudflare.
# Chamado pelo LaunchAgent mx.empleosalud.recolha através de ~/Localhost/recolhas-mac/run.sh.
#
# Requisitos: ~/Localhost/vagaeducacao/.venv-scrapers (httpx, bs4, lxml, playwright) e
# ~/.config/vagasaude/empleosalud-mx.env com EMPLEOSALUD_SCRAPER_API_TOKEN=... (chmod 600).
# DRY_RUN=1 recolhe e mostra, sem ingerir. MX_SOURCES="lm-polanco tecsalud" limita as fontes.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

export PATH="/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:${PATH:-}"
VPS="${VPS:-portal@62.83.172.119}"
PORT="${TUNNEL_PORT:-39041}"
PY="${SCRAPERS_PYTHON:-$HOME/Localhost/vagaeducacao/.venv-scrapers/bin/python}"
ENV_FILE="${ENV_FILE:-$HOME/.config/vagasaude/empleosalud-mx.env}"
DRY="${DRY_RUN:-0}"
export BRAVE_PROFILE="${BRAVE_PROFILE:-$HOME/.cache/vagasaude/brave-recolha-mx}"

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
export SCRAPER_API_TOKEN="${SCRAPER_API_TOKEN:-${EMPLEOSALUD_SCRAPER_API_TOKEN:-}}"
: "${SCRAPER_API_TOKEN:?token em falta em $ENV_FILE}"

run_sources() {
  local args=()
  [[ "$DRY" == "1" ]] && args+=(--dry-run)
  if [[ -n "${MX_SOURCES:-}" ]]; then
    local rc=0
    for s in $MX_SOURCES; do caffeinate -i "$PY" run.py --source "$s" ${args[@]+"${args[@]}"} || rc=1; done
    return $rc
  fi
  caffeinate -i "$PY" run.py --source all ${args[@]+"${args[@]}"}
}

echo "[$(date '+%F %T')] MX saúde (Mac) dry=$DRY fontes=${MX_SOURCES:-all}"
if [[ "$DRY" == "1" ]]; then
  run_sources
  exit $?
fi

for attempt in 1 2 3; do
  SOCK="$(mktemp -u /tmp/empleosalud-mx-tunnel.XXXXXX)"
  if ssh -M -S "$SOCK" -fNT -o ExitOnForwardFailure=yes -o BatchMode=yes \
    -o ServerAliveInterval=30 -o ServerAliveCountMax=6 -o ConnectTimeout=20 \
    -L "127.0.0.1:${PORT}:127.0.0.1:3021" "$VPS"; then
    export INGEST_BASE_URL="http://127.0.0.1:${PORT}"
    rc=0
    run_sources || rc=1
    ssh -S "$SOCK" -O exit "$VPS" >/dev/null 2>&1 || true
    # Indexing API (projeto Google Cloud próprio, 200/dia): script no servidor, em segundo plano.
    ssh -o BatchMode=yes -o ConnectTimeout=20 "$VPS" \
      'nohup /var/www/empleosalud/scrapers/run-indexing.sh >> /var/www/empleosalud/logs/indexing.log 2>&1 </dev/null &' \
      && echo "[$(date '+%F %T')] indexação MX agendada" || echo "[$(date '+%F %T')] AVISO: indexação MX falhou"
    # Limpa a cache Cloudflare da zona MX (regra de cache de 2 h desde 14/12), mesmo que uma fonte tenha falhado.
    ssh -o BatchMode=yes -o ConnectTimeout=20 "$VPS" \
      'nohup /var/www/vagasaude/cf_purge_later.sh b9b2cd136c514125070d5c2a2938cfc5 >> /var/www/vagasaude/logs/cf-purge.log 2>&1 </dev/null &' \
      && echo "[$(date '+%F %T')] purge Cloudflare MX agendado" || echo "[$(date '+%F %T')] AVISO: purge Cloudflare falhou"
    if [[ "$rc" -eq 0 ]]; then
      echo "[$(date '+%F %T')] MX saúde: concluído"
      exit 0
    fi
    # Uma fonte com erro não repete a recolha inteira (Pandapé demora ~10 min): fica para a próxima corrida.
    echo "[$(date '+%F %T')] AVISO: pelo menos uma fonte falhou (ver acima); as outras foram ingeridas"
    exit 1
  fi
  echo "[$(date '+%F %T')] túnel falhou (tentativa $attempt); nova tentativa em 60 s"
  sleep 60
done
echo "[$(date '+%F %T')] ERRO: túnel SSH para a app MX falhou após 3 tentativas"
exit 1
