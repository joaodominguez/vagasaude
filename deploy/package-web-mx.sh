#!/usr/bin/env bash
# Empacota o standalone Next.js (apps/web-es, México: empleosalud.com.mx) para deploy no VPS.
# Uso: ./deploy/package-web-mx.sh [saida.tar.gz]   (SO empacota; nada corre no servidor)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WEB="$ROOT/apps/web-es"
SHA="$(git -C "$ROOT" rev-parse --short HEAD)"
OUT="${1:-/tmp/empleosalud-$SHA.tar.gz}"
STAGE="$(mktemp -d)"

cleanup() { rm -rf "$STAGE"; }
trap cleanup EXIT

if [[ ! -d "$WEB/.next/standalone" || ! -d "$WEB/.next/static" ]]; then
  echo "Build em falta. Corre: (cd apps/web-es && npm run build)" >&2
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
# no VPS regenerar a partir de /var/www/empleosalud/data.
# O mesmo para outras páginas estáticas que dependem dos dados (hub de
# convocatorias e índice de salários): senão saem vazias/noindex até ao 1º revalidate.
for page in index convocatorias salarios datos quienes-somos empresas; do
  rm -f "$STAGE/.next/server/app/$page.html" \
    "$STAGE/.next/server/app/$page.rsc" \
    "$STAGE/.next/server/app/$page.meta"
  rm -rf "$STAGE/.next/server/app/$page.segments" 2>/dev/null || true
done

# Páginas nuevas con datos (2026-11-20): /empleo/hoy y su paginación. Prerenderizadas en el build =
# datos del jobs.json del Mac; borrarlas para que la 1.ª petición en el VPS las genere con datos reales.
rm -f "$STAGE/.next/server/app/empleo/hoy.html" \
  "$STAGE/.next/server/app/empleo/hoy.rsc" \
  "$STAGE/.next/server/app/empleo/hoy.meta"
rm -rf "$STAGE/.next/server/app/empleo/hoy.segments" 2>/dev/null || true

# Retirar os prerenders ISR do build (feito no Mac, sem os dados do VPS) e ficheiros ._: senão a 1.ª versão
# servida sai sem vagas («0 vagas» na home do empleosalud.com.mx, 02/12/2026). Falha se a home pré-gerada ficar no pacote.
python3 "$(dirname "$0")/strip-isr.py" "$STAGE"
COPYFILE_DISABLE=1 tar --no-xattrs -C "$STAGE" -czf "$OUT" .
echo "OK $OUT (css=$CSS_COUNT, data prerenders stripped: index convocatorias salarios datos empresas empleo/hoy)"
