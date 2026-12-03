#!/usr/bin/env bash
# Empacota o standalone Next.js para deploy no VPS.
# Uso: ./deploy/package-web.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WEB="$ROOT/apps/web"
SHA="$(git -C "$ROOT" rev-parse --short HEAD)"
OUT="${1:-/tmp/vagasaude-$SHA.tar.gz}"
STAGE="$(mktemp -d)"

cleanup() { rm -rf "$STAGE"; }
trap cleanup EXIT

if [[ ! -d "$WEB/.next/standalone" || ! -d "$WEB/.next/static" ]]; then
  echo "Build em falta. Corre: (cd apps/web && npm run build)" >&2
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

# Páginas ISR que dependem dos dados (jobs.json em DATA_DIR no VPS). O build no Mac não tem esses dados e o prerender
# sai vazio («0 vagas mais recentes» na home, 02/12/2026): apagar HTML/RSC/meta/segments para a 1.ª request no VPS
# gerar a página com os dados reais. Não apagar as pastas de código (ex.: vagas/hoje/).
for page in index concursos dados empresas salarios vagas/hoje sobre-nos; do
  rm -f "$STAGE/.next/server/app/$page.html" \
    "$STAGE/.next/server/app/$page.rsc" \
    "$STAGE/.next/server/app/$page.meta"
  rm -rf "$STAGE/.next/server/app/$page.segments" 2>/dev/null || true
done

# Travão: se a home pré-gerada ainda estiver no pacote, não empacotar.
if [[ -e "$STAGE/.next/server/app/index.html" ]]; then
  echo "ERRO: index.html (home pré-gerada sem dados) ainda no pacote" >&2
  exit 1
fi

# Retirar os prerenders ISR do build (feito no Mac, sem os dados do VPS) e ficheiros ._: senão a 1.ª versão
# servida sai sem vagas («0 vagas» na home do vagasaude.pt, 02/12/2026). Falha se a home pré-gerada ficar no pacote.
python3 "$(dirname "$0")/strip-isr.py" "$STAGE"
COPYFILE_DISABLE=1 tar --no-xattrs -C "$STAGE" -czf "$OUT" .
echo "OK $OUT (css=$CSS_COUNT)"
