"""Último recurso do Mac (regra do utilizador 07/12/2026: servidor → Mac → Brave): HTML de UMA página aberta
num Brave com janela normal fora do ecrã e perfil próprio (~/.cache/vagasaude/brave-<nome>).

Usado quando o pedido normal dá 403/429/503 (ex.: Ordem dos Enfermeiros atrás da verificação da Cloudflare,
que bloqueia o modo headless mas deixa passar um browser normal). Uma página por corrida, sem cliques nem
formulários; desiste ao fim de `wait` segundos se a verificação não passar.
"""
from __future__ import annotations

import json
import os
import subprocess
import time

import httpx
import websocket

BRAVE = "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"


class BraveUnavailable(RuntimeError):
    pass


def fetch_html(url: str, name: str, port: int, wait: int = 40, ready_text: str = "") -> str:
    if not os.path.exists(BRAVE):
        raise BraveUnavailable("Brave não instalado")
    profile = os.path.expanduser(f"~/.cache/vagasaude/brave-{name}")
    os.makedirs(profile, exist_ok=True)
    proc = subprocess.Popen(
        [BRAVE, "--window-position=-3000,-3000", "--window-size=1200,900", f"--user-data-dir={profile}",
         f"--remote-debugging-port={port}", "--no-first-run", "--no-default-browser-check", "about:blank"],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    try:
        for _ in range(40):
            try:
                httpx.get(f"http://127.0.0.1:{port}/json/version", timeout=1)
                break
            except httpx.HTTPError:
                time.sleep(0.5)
        else:
            raise BraveUnavailable("Brave não arrancou")
        target = next(t for t in httpx.get(f"http://127.0.0.1:{port}/json/list", timeout=5).json() if t["type"] == "page")
        ws = websocket.create_connection(target["webSocketDebuggerUrl"], timeout=30, suppress_origin=True)
        counter = [0]

        def call(method: str, **params):
            counter[0] += 1
            ws.send(json.dumps({"id": counter[0], "method": method, "params": params}))
            while True:
                msg = json.loads(ws.recv())
                if msg.get("id") == counter[0]:
                    return msg.get("result") or {}

        def evaluate(expr: str):
            return (call("Runtime.evaluate", expression=expr, returnByValue=True).get("result") or {}).get("value")

        call("Page.navigate", url=url)
        for _ in range(wait):
            time.sleep(1)
            title = (evaluate("document.title") or "").lower()
            if "just a moment" in title or "um momento" in title or evaluate("document.readyState") != "complete":
                continue
            html = evaluate("document.documentElement.outerHTML") or ""
            if not ready_text or ready_text in html:
                return html
        raise BraveUnavailable(f"verificação não passou em {wait} s")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            proc.kill()
