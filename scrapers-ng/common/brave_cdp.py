"""Brave on the Mac, driven through the DevTools protocol (CDP), for sources whose site challenges both the server and
plain HTTP clients from the Mac (Cloudflare "Just a moment") and that gave us permission to use their jobs.

Used by: fuzu (permission given to the owner on 09/12/2026). Runs only from the Mac (run-off-vps.sh); the server skips
these sources (SKIP_SOURCES in run-scrapers.sh).
Rules: own profile (~/.cache/vagasaude/brave-ng-avaliacao), window off-screen, human pace between requests, no login,
no forms. If the page is still a challenge after the wait, the run stops (BraveBlocked): we never try to get past it.
Playwright is not used: its Brave stays on the challenge page; a normal Brave started here passes like a person's.
`websocket-client` is imported lazily so the server (which never runs these sources) does not need it.
"""
from __future__ import annotations

import json
import os
import random
import re
import subprocess
import time

import httpx

BRAVE = os.environ.get("BRAVE_BIN", "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser")
PROFILE = os.path.expanduser(os.environ.get("BRAVE_PROFILE", "~/.cache/vagasaude/brave-ng-avaliacao"))
PORT = int(os.environ.get("BRAVE_CDP_PORT", "9341"))
CHALLENGE = re.compile(r"Just a moment|Attention Required|Um momento|Checking your browser", re.I)


class BraveBlocked(RuntimeError):
    """The site answered with a challenge or a 403: stop, do not retry."""


def human_pause(low: float = 5.0, high: float = 9.0) -> None:
    time.sleep(random.uniform(low, high))


class BraveSession:
    def __init__(self) -> None:
        self._ws = None
        self._n = 0
        self._started = False

    # -- lifecycle -------------------------------------------------------------------------------------------------
    def _up(self) -> bool:
        try:
            httpx.get(f"http://127.0.0.1:{PORT}/json/version", timeout=1)
            return True
        except httpx.HTTPError:
            return False

    def __enter__(self) -> "BraveSession":
        import websocket  # lazy: Mac only

        if not self._up():
            if not os.path.exists(BRAVE):
                raise RuntimeError(f"Brave not found at {BRAVE}")
            os.makedirs(PROFILE, exist_ok=True)
            subprocess.Popen(
                [BRAVE, f"--user-data-dir={PROFILE}", f"--remote-debugging-port={PORT}", "--no-first-run",
                 "--no-default-browser-check", "--hide-crash-restore-bubble", "--window-position=-3000,-3000", "--window-size=1366,900", "about:blank"],
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
            self._started = True
            for _ in range(40):
                if self._up():
                    break
                time.sleep(0.5)
            else:
                raise RuntimeError("Brave did not start")
        targets = httpx.get(f"http://127.0.0.1:{PORT}/json/list", timeout=5).json()
        pages = [t for t in targets if t.get("type") == "page"]
        # One tab only: close anything left over (restored or opened by an earlier run). Port 9341 = our own profile.
        for extra in pages[1:]:
            httpx.get(f"http://127.0.0.1:{PORT}/json/close/{extra['id']}", timeout=5)
        page = pages[0] if pages else None
        if page is None:
            page = httpx.put(f"http://127.0.0.1:{PORT}/json/new?about:blank", timeout=5).json()
        self._ws = websocket.create_connection(page["webSocketDebuggerUrl"], timeout=60, suppress_origin=True)
        self.call("Page.enable")
        return self

    def __exit__(self, *exc) -> None:
        try:
            if self._started:
                self.call("Browser.close")
        except Exception:  # noqa: BLE001 - closing is best effort
            pass
        finally:
            if self._ws is not None:
                try:
                    self._ws.close()
                except Exception:  # noqa: BLE001
                    pass

    # -- protocol --------------------------------------------------------------------------------------------------
    def call(self, method: str, **params):
        self._n += 1
        self._ws.send(json.dumps({"id": self._n, "method": method, "params": params}))
        while True:
            msg = json.loads(self._ws.recv())
            if msg.get("id") == self._n:
                if "error" in msg:
                    raise RuntimeError(msg["error"])
                return msg.get("result") or {}

    def evaluate(self, expression: str, await_promise: bool = False):
        res = self.call("Runtime.evaluate", expression=expression, returnByValue=True, awaitPromise=await_promise)
        if res.get("exceptionDetails"):
            raise RuntimeError(str(res["exceptionDetails"])[:300])
        return (res.get("result") or {}).get("value")

    # -- helpers ---------------------------------------------------------------------------------------------------
    def open(self, url: str, wait: float = 40) -> str:
        """Navigate and wait for a normal page; return its title. BraveBlocked if the challenge never clears."""
        self.call("Page.navigate", url=url)
        end = time.monotonic() + wait
        state = ""
        while time.monotonic() < end:
            time.sleep(1.5)
            state = self.evaluate("document.readyState + '|' + document.title") or ""
            if state.startswith("complete|") and not CHALLENGE.search(state):
                time.sleep(2)
                return state.split("|", 1)[1]
        raise BraveBlocked(f"still on a challenge page after {wait:.0f}s: {url} ({state[:80]!r})")

    def get_json(self, path: str):
        """GET a same-origin URL from inside the page (its cookies, its headers). BraveBlocked on 403/challenge."""
        expr = (f"fetch({json.dumps(path)}, {{credentials: 'include', headers: {{Accept: 'application/json'}}}})"
                ".then(async r => [r.status, await r.text()])")
        status, body = self.evaluate(expr, await_promise=True)
        if status in (403, 429, 503) or CHALLENGE.search((body or "")[:2000]):
            raise BraveBlocked(f"HTTP {status} on {path}")
        if status != 200:
            raise RuntimeError(f"HTTP {status} on {path}: {(body or '')[:200]}")
        return json.loads(body)
