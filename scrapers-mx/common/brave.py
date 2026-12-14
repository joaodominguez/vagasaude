"""Último recurso del Mac (regla del 07/12/2026: servidor -> Mac -> Brave): HTML de páginas abiertas en un Brave
real (ventana fuera de pantalla, perfil propio ~/.cache/vagasaude/brave-testes) con Playwright.

Se usa SOLO cuando la petición normal da 403/429/503 (Pandapé: awselb 403 al UA del bot; en Brave abre sin desafío y
su robots.txt lo permite todo salvo /Apply/). Una visita por URL, ritmo lento (>= 3 s), sin clics ni formularios;
ante un desafío, captcha, login o 403/429 se PARA (BraveBlocked) y nunca se intenta saltar.
"""
from __future__ import annotations

import os
import time

BRAVE = "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"
# A recolha automática (run-mx-mac.sh) usa um perfil próprio via BRAVE_PROFILE, para não chocar com testes manuais.
PROFILE = os.path.expanduser(os.environ.get("BRAVE_PROFILE") or "~/.cache/vagasaude/brave-testes")
CHALLENGE_MARKERS = ("just a moment", "un momento", "attention required", "captcha", "access denied", "verify you are human", "iniciar sesión", "sign in")


class BraveUnavailable(RuntimeError):
    pass


class BraveBlocked(RuntimeError):
    """Desafío, captcha, login o bloqueo: la corrida se detiene (nunca se intenta saltar)."""


class BraveSession:
    def __init__(self, min_interval: float = 3.0, profile: str = PROFILE):
        self.min_interval = min_interval
        self.profile = profile
        self._pw = None
        self._ctx = None
        self._page = None
        self._last = 0.0

    def __enter__(self) -> "BraveSession":
        if not os.path.exists(BRAVE):
            raise BraveUnavailable("Brave no instalado")
        from playwright.sync_api import sync_playwright  # import tardío: solo hace falta en el Mac

        os.makedirs(self.profile, exist_ok=True)
        self._pw = sync_playwright().start()
        self._ctx = self._pw.chromium.launch_persistent_context(
            self.profile, executable_path=BRAVE, headless=False, args=["--window-position=-3000,-3000"]
        )
        self._page = self._ctx.pages[0] if self._ctx.pages else self._ctx.new_page()
        return self

    def __exit__(self, *exc) -> None:
        try:
            if self._ctx:
                self._ctx.close()
        finally:
            if self._pw:
                self._pw.stop()

    def get(self, url: str) -> tuple[int, str, str]:
        """(status, html, content-type). Lanza BraveBlocked ante desafío/403/429/login."""
        wait = self.min_interval - (time.monotonic() - self._last)
        if wait > 0:
            time.sleep(wait)
        self._last = time.monotonic()
        try:
            response = self._page.goto(url, wait_until="domcontentloaded", timeout=45000)
            self._page.wait_for_timeout(1500)
            html_now = self._page.content()
        except Exception as exc:  # noqa: BLE001 - pestaña caída ("Target crashed"): pestaña nueva y UN reintento
            if "crash" not in str(exc).lower() and "closed" not in str(exc).lower():
                raise
            print(f"[brave] pestaña caída, se abre una nueva y se reintenta una vez: {url}")
            try:
                self._page.close()
            except Exception:  # noqa: BLE001
                pass
            self._page = self._ctx.new_page()
            time.sleep(self.min_interval)
            response = self._page.goto(url, wait_until="domcontentloaded", timeout=45000)
            self._page.wait_for_timeout(1500)
            html_now = self._page.content()
        status = response.status if response else 0
        ctype = (response.headers.get("content-type", "") if response else "") or ""
        if status in (403, 429, 503):
            raise BraveBlocked(f"{status} en {url}")
        title = (self._page.title() or "").lower()
        if any(mark in title for mark in CHALLENGE_MARKERS):
            raise BraveBlocked(f"desafío/login en {url}: {title[:60]}")
        if "text/plain" in ctype:
            text = self._page.inner_text("body")
            return status, text, ctype
        return status, html_now, ctype
