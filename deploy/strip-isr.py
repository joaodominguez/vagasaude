#!/usr/bin/env python3
"""Retira de um pacote standalone Next.js (pasta de staging) os prerenders ISR feitos no build e os ficheiros ._ (AppleDouble).

O build corre no Mac, sem os dados do VPS (jobs.json/jobs.db): as páginas ISR pré-geradas saem vazias ou desatualizadas
(02/12/2026: home do vagasaude.pt com «0 vagas»; artigos sem a secção de vagas). Sem o prerender, a 1.ª request no VPS
gera a página com os dados reais. Não retira rotas com parâmetros e dynamicParams=false (fallback: false), que dariam 404.
Uso: strip-isr.py <pasta-staging>"""
import json, os, shutil, sys

stage = sys.argv[1]
app = os.path.join(stage, ".next/server/app")
m = json.load(open(os.path.join(stage, ".next/prerender-manifest.json")))
stripped, ad = [], 0
for root, _, files in os.walk(stage):
    for f in files:
        if f.startswith("._"):
            os.remove(os.path.join(root, f)); ad += 1
for route, v in m["routes"].items():
    src = v.get("srcRoute")
    if v.get("initialRevalidateSeconds") in (False, None):
        continue
    if src != route and m.get("dynamicRoutes", {}).get(src, {}).get("fallback") is False:
        continue
    base = "index" if route == "/" else route.lstrip("/")
    hit = False
    for ext in (".html", ".rsc", ".meta", ".body"):
        p = os.path.join(app, base + ext)
        if os.path.isfile(p):
            os.remove(p); hit = True
    seg = os.path.join(app, base + ".segments")
    if os.path.isdir(seg):
        shutil.rmtree(seg); hit = True
    if hit:
        stripped.append(route)
if os.path.exists(os.path.join(app, "index.html")):
    sys.exit("ERRO: index.html (home pré-gerada sem dados) ainda no pacote")
print(f"strip-isr: {len(stripped)} páginas ISR retiradas, {ad} ficheiros ._ removidos")
