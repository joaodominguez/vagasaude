"""Net-Empregos: anúncio completo das vagas em espera, lido num Brave (Mac).

Desde 04/12/2026 as páginas de detalhe do Net-Empregos passam por uma verificação em
JavaScript (/nechk.html) que o httpx não executa; num browser a página abre logo. Este
passo abre só as vagas que ainda não têm descrição na cache, ao ritmo de uma pessoa,
num Brave sem janela com perfil próprio, e grava na mesma cache que o scraper usa.
Corre antes do run-net-empregos-off-vps.sh (fase 1 e 2 reutilizam a cache).

Uso: NET_EMPREGOS_DETAIL_CACHE=… python tools/net_empregos_browser.py [--max 40]
"""
from __future__ import annotations

import argparse
import json
import os
import random
import subprocess
import sys
import time
from datetime import datetime, timezone

import httpx
import websocket

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ["NET_EMPREGOS_MAX_DETAILS"] = "0"  # a listagem não faz pedidos de detalhe

from sources import net_empregos as ne  # noqa: E402

BRAVE = "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"
PROFILE = os.path.expanduser("~/.cache/vagasaude/brave-net-empregos")
PORT = 9339
MIN_WAIT, MAX_WAIT = 6.0, 11.0


class Cdp:
    def __init__(self, ws_url: str) -> None:
        self.ws = websocket.create_connection(ws_url, timeout=30, suppress_origin=True)
        self.n = 0

    def call(self, method: str, **params):
        self.n += 1
        self.ws.send(json.dumps({"id": self.n, "method": method, "params": params}))
        while True:
            msg = json.loads(self.ws.recv())
            if msg.get("id") == self.n:
                if "error" in msg:
                    raise RuntimeError(msg["error"])
                return msg.get("result") or {}

    def eval(self, expr: str):
        res = self.call("Runtime.evaluate", expression=expr, returnByValue=True)
        return (res.get("result") or {}).get("value")


def start_brave() -> subprocess.Popen:
    os.makedirs(PROFILE, exist_ok=True)
    proc = subprocess.Popen(
        [BRAVE, "--headless=new", f"--user-data-dir={PROFILE}", f"--remote-debugging-port={PORT}",
         "--no-first-run", "--no-default-browser-check", "--disable-gpu", "about:blank"],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    for _ in range(40):
        try:
            httpx.get(f"http://127.0.0.1:{PORT}/json/version", timeout=1)
            return proc
        except httpx.HTTPError:
            time.sleep(0.5)
    proc.kill()
    raise RuntimeError("Brave não arrancou")


def page_ws() -> str:
    for target in httpx.get(f"http://127.0.0.1:{PORT}/json/list", timeout=5).json():
        if target.get("type") == "page":
            return target["webSocketDebuggerUrl"]
    return httpx.put(f"http://127.0.0.1:{PORT}/json/new?about:blank", timeout=5).json()["webSocketDebuggerUrl"]


def load_html(cdp: Cdp, url: str) -> str:
    cdp.call("Page.navigate", url=url)
    deadline = time.monotonic() + 25
    html = ""
    while time.monotonic() < deadline:
        time.sleep(1.0)
        state = cdp.eval("[document.readyState, location.pathname].join('|')") or ""
        if state.startswith("complete|") and "nechk" not in state:
            html = cdp.eval("document.documentElement.outerHTML") or ""
            if "JobPosting" in html or ne._is_login_wall(html):
                return html
    return html


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--max", type=int, default=40)
    args = ap.parse_args()
    cache_path = os.environ.get(ne.DETAIL_CACHE_ENV)
    if not cache_path:
        print("[net_empregos-browser] NET_EMPREGOS_DETAIL_CACHE em falta")
        return 2
    if not os.path.exists(BRAVE):
        print("[net_empregos-browser] Brave não instalado; nada feito")
        return 0

    jobs = ne.NetEmpregosScraper().fetch()
    cache = ne._load_detail_cache(cache_path)
    todo = [j for j in jobs if j.source_id not in cache
            and (j.description or "").rstrip().endswith(("...", "…"))]
    todo.sort(key=lambda j: j.published_at or "", reverse=True)
    print(f"[net_empregos-browser] {len(todo)} vagas sem anúncio completo; a abrir até {args.max}")
    if not todo:
        return 0

    proc = start_brave()
    ok = fail = 0
    try:
        cdp = Cdp(page_ws())
        cdp.call("Page.enable")
        for job in todo[: args.max]:
            html = load_html(cdp, job.application_url)
            if html and ne._is_login_wall(html):
                print("[net_empregos-browser] login wall: parar")
                break
            text = ne._parse_detail_description(html) if html else None
            if text:
                cache[job.source_id] = {
                    "description": text[:8000],
                    "fetched_at": datetime.now(timezone.utc).isoformat(),
                }
                ok += 1
                fail = 0
            else:
                fail += 1
                if fail >= ne.DETAIL_MAX_CONSECUTIVE_FAILURES:
                    print(f"[net_empregos-browser] {fail} páginas seguidas sem descrição: parar")
                    break
            time.sleep(random.uniform(MIN_WAIT, MAX_WAIT))
    finally:
        ne._save_detail_cache(cache_path, cache)
        proc.terminate()
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            proc.kill()
    print(f"[net_empregos-browser] {ok} anúncios completos gravados na cache ({len(cache)} no total)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
