"""Minimal robots.txt guard (supports `*` and `$` wildcards, Allow/Disallow, Crawl-delay).

Python's urllib.robotparser does not understand wildcards (e.g. ReliefWeb's `Disallow: /*&page=*`),
so a small matcher lives here. Scrapers call `RobotsGuard.allowed(url)` BEFORE every path they fetch.
Fail-closed: if robots.txt cannot be read (429/5xx/timeout) the host is treated as disallowed.
A 404 on robots.txt means "no rules" (everything allowed).
"""
from __future__ import annotations

import re
from urllib.parse import urlparse

import httpx

from common.http import DEFAULT_HEADERS

AGENT_TOKENS = ("medjobsnigeriabot", "*")


def _rule_regex(path: str) -> re.Pattern:
    anchored = path.endswith("$")
    body = path[:-1] if anchored else path
    pattern = "".join(".*" if ch == "*" else re.escape(ch) for ch in body)
    return re.compile("^" + pattern + ("$" if anchored else ""))


class RobotsRules:
    def __init__(self, text: str):
        self.rules: list[tuple[bool, str, re.Pattern]] = []  # (allow, path, regex)
        self.crawl_delay: float | None = None
        self._parse(text)

    def _parse(self, text: str) -> None:
        groups: list[tuple[list[str], list[tuple[str, str]]]] = []
        agents: list[str] = []
        items: list[tuple[str, str]] = []
        last_was_agent = False
        for raw in text.splitlines():
            line = raw.split("#", 1)[0].strip()
            if ":" not in line:
                continue
            key, value = (p.strip() for p in line.split(":", 1))
            key = key.lower()
            if key == "user-agent":
                if not last_was_agent and (agents or items):
                    groups.append((agents, items))
                    agents, items = [], []
                agents.append(value.lower())
                last_was_agent = True
            else:
                last_was_agent = False
                if key in ("allow", "disallow", "crawl-delay"):
                    items.append((key, value))
        if agents or items:
            groups.append((agents, items))
        chosen = None
        for token in AGENT_TOKENS:  # most specific first
            for group_agents, group_items in groups:
                if token in group_agents:
                    chosen = group_items
                    break
            if chosen is not None:
                break
        for key, value in chosen or []:
            if key == "crawl-delay":
                try:
                    self.crawl_delay = float(value)
                except ValueError:
                    pass
            elif value:  # empty Disallow = allow everything
                self.rules.append((key == "allow", value, _rule_regex(value)))

    def allowed(self, path_and_query: str) -> bool:
        best: tuple[int, bool] | None = None
        for allow, raw, regex in self.rules:
            if regex.match(path_and_query):
                score = (len(raw), allow)
                if best is None or score > (best[0], best[1]):
                    best = (len(raw), allow)
        return True if best is None else best[1]


class RobotsGuard:
    def __init__(self, client=None):
        self.client = client
        self._cache: dict[str, RobotsRules | None] = {}

    def _load(self, base: str) -> RobotsRules | None:
        if base in self._cache:
            return self._cache[base]
        rules: RobotsRules | None
        try:
            if self.client is not None:
                self.client._throttle()
                response = self.client.client.get(f"{base}/robots.txt")
            else:
                response = httpx.get(f"{base}/robots.txt", headers=DEFAULT_HEADERS, timeout=30, follow_redirects=True)
            if response.status_code == 404:
                rules = RobotsRules("")
            elif response.status_code == 200 and "html" not in response.headers.get("content-type", "").lower():
                rules = RobotsRules(response.text)
            elif response.status_code == 200:
                rules = RobotsRules("")  # HTML served instead of robots.txt: no rules published
            else:
                rules = None  # 429/403/5xx: cannot verify -> fail closed
        except httpx.HTTPError:
            rules = None
        self._cache[base] = rules
        return rules

    def allowed(self, url: str) -> bool:
        parts = urlparse(url)
        base = f"{parts.scheme}://{parts.netloc}"
        rules = self._load(base)
        if rules is None:
            return False
        target = parts.path or "/"
        if parts.query:
            target += "?" + parts.query
        return rules.allowed(target)

    def crawl_delay(self, url: str) -> float | None:
        parts = urlparse(url)
        rules = self._load(f"{parts.scheme}://{parts.netloc}")
        return rules.crawl_delay if rules else None


def polite_get_text(client, guard: RobotsGuard, url: str, **kwargs) -> str | None:
    """GET `url` only if robots.txt allows it (returns None when disallowed)."""
    if not guard.allowed(url):
        print(f"[robots] disallowed, skipped: {url}")
        return None
    return client.get_text(url, **kwargs)
