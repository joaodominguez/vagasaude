#!/usr/bin/env bash
# Empacota o standalone Next.js (apps/web-br) para deploy no VPS.
# Uso: ./deploy/package-web-br.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WEB="$ROOT/apps/web-br"
SHA="$(git -C "$ROOT" rev-parse --short HEAD)"
OUT="${1:-/tmp/vagasaudebr-$SHA.tar.gz}"
STAGE="$(mktemp -d)"

cleanup() { rm -rf "$STAGE"; }
trap cleanup EXIT

if [[ ! -d "$WEB/.next/standalone" || ! -d "$WEB/.next/static" ]]; then
  echo "Build em falta. Corre: (cd apps/web-br && npm run build)" >&2
  exit 1
fi

cp -a "$WEB/.next/standalone/." "$STAGE/"
mkdir -p "$STAGE/.next/static"
# Importante: copiar o *conteúdo* de static/ para não criar .next/static/static
cp -a "$WEB/.next/static/." "$STAGE/.next/static/"
cp -a "$WEB/public" "$STAGE/public"

if [[ -d "$STAGE/.next/static/static" ]]; then
  echo "ERRO: estrutura aninhada .next/static/static detectada" >&2
  exit 1
fi

CSS_COUNT="$(find "$STAGE/.next/static" -name '*.css' | wc -l | tr -d ' ')"
if [[ "$CSS_COUNT" -lt 1 ]]; then
  echo "ERRO: nenhum CSS em .next/static" >&2
  exit 1
fi

# Homepage / listagens ISR dependem de DATA_DIR em produção. Builds locais
# sem jobs.json bakeiam seed (3 vagas) no HTML — apagar para a 1ª request
# no VPS regenerar a partir de /var/www/vagasaudebr/data.
rm -f "$STAGE/.next/server/app/index.html" \
  "$STAGE/.next/server/app/index.rsc" \
  "$STAGE/.next/server/app/index.meta"
rm -rf "$STAGE/.next/server/app/index.segments" 2>/dev/null || true

# Páginas novas com dados (2026-11-20): /vagas/hoje e paginação. Prerendered no build = dados do
# jobs.json do Mac; apagar para a 1ª request no VPS gerar com os dados reais.
rm -f "$STAGE/.next/server/app/vagas/hoje.html" \
  "$STAGE/.next/server/app/vagas/hoje.rsc" \
  "$STAGE/.next/server/app/vagas/hoje.meta"
rm -rf "$STAGE/.next/server/app/vagas/hoje.segments" 2>/dev/null || true

# Retirar os prerenders ISR do build (feito no Mac, sem os dados do VPS) e ficheiros ._: senão a 1.ª versão
# servida sai sem vagas («0 vagas» na home do vagasaude.pt, 02/12/2026). Falha se a home pré-gerada ficar no pacote.
python3 "$(dirname "$0")/strip-isr.py" "$STAGE"
COPYFILE_DISABLE=1 tar --no-xattrs -C "$STAGE" -czf "$OUT" .
echo "OK $OUT (css=$CSS_COUNT, homepage prerender stripped)"
