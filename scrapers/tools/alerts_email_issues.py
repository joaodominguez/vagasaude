#!/usr/bin/env python3
"""Marca nos alertas (data/alerts.json) os emails com problema de entrega, para aparecerem no admin.

- bounce / complaint: o último email enviado a esse endereço (Resend) ficou "bounced" ou "complained".
- invalid_domain: o domínio do email não tem MX nem A (ex.: gmail.con, sapo.p).
Limpa a marca de bounce/complaint quando um email posterior foi entregue.

Os 4 sites de saúde usam a mesma conta Resend (chave em /var/www/vagasaude/.env.production).
A app guarda/limpa o campo `emailIssue` (lib/alerts.ts) e mostra-o em /admin/alertas (IT: /admin/avvisi).
Cron (portal): diário. Uso: alerts_email_issues.py [--dry-run] [--days 30]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

SITES = ["vagasaude", "vagasaudebr", "vacantessalud", "offertesanita"]
KEY_ENV = "/var/www/vagasaude/.env.production"
BAD_EVENTS = {"bounced": "bounce", "complained": "complaint"}
GOOD_EVENTS = {"delivered", "opened", "clicked"}


def provider_of(env: dict) -> str:
    return "emailit" if (env.get("EMAIL_PROVIDER") or "").strip().lower() == "emailit" else "resend"


# Listagem de emails recentes (anti-duplicados / bounces). Resend: cursor "after"; Emailit: GET /v2/emails com page/limit
# (exige chave "full"). Com EMAIL_PROVIDER=emailit junta também a lista da Resend (se RESEND_API_KEY existir): cobre o que
# saiu pela Resend antes da troca; se a Emailit falhar, fica só a Resend; se falharem as duas, levanta o erro.
def resend_recent(key: str, cutoff: str, ua: str) -> list[dict]:
    out: list[dict] = []
    after = None
    for _ in range(300):
        url = "https://api.resend.com/emails?limit=100" + (f"&after={after}" if after else "")
        req = urllib.request.Request(url, headers={"Authorization": f"Bearer {key}", "User-Agent": ua})
        try:
            data = json.load(urllib.request.urlopen(req, timeout=30))
        except urllib.error.HTTPError as err:
            if err.code == 429:
                time.sleep(1.5)
                continue
            raise
        items = data.get("data", [])
        out += items
        if not data.get("has_more") or not items or items[-1]["created_at"][:19].replace("T", " ") < cutoff:
            break
        after = items[-1]["id"]
        time.sleep(0.6)
    return out


def emailit_recent(key: str, cutoff: str, ua: str) -> list[dict]:
    if not key:
        raise RuntimeError("EMAILIT_API_KEY em falta")
    out: list[dict] = []
    page = 1
    for _ in range(300):
        qs = urllib.parse.urlencode({"limit": 100, "page": page, "date_from": cutoff[:10]})
        req = urllib.request.Request("https://api.emailit.com/v2/emails?" + qs,
                                     headers={"Authorization": f"Bearer {key}", "User-Agent": ua})
        try:
            data = json.load(urllib.request.urlopen(req, timeout=30))
        except urllib.error.HTTPError as err:
            if err.code == 429:
                time.sleep(1.5)
                continue
            raise
        items = data.get("data") or []
        for it in items:
            to = it.get("to")
            out.append(dict(it, to=[to] if isinstance(to, str) else (to or []),
                            created_at=(it.get("created_at") or "")[:19].replace("T", " "),
                            last_event=it.get("last_event") or it.get("status")))
        if not items or not data.get("next_page_url") or out[-1]["created_at"] < cutoff:
            break
        page += 1
        time.sleep(0.6)
    return out


def recent_emails(env: dict, cutoff: str, ua: str) -> list[dict]:
    """cutoff = "YYYY-MM-DD HH:MM:SS" (UTC)."""
    if provider_of(env) != "emailit":
        return resend_recent(env.get("RESEND_API_KEY", ""), cutoff, ua)
    items: list[dict] = []
    err: Exception | None = None
    try:
        items = emailit_recent(env.get("EMAILIT_API_KEY", ""), cutoff, ua)
    except Exception as e:  # noqa: BLE001
        err = e
    if env.get("RESEND_API_KEY"):
        try:
            items = items + resend_recent(env["RESEND_API_KEY"], cutoff, ua)
        except Exception as e:  # noqa: BLE001
            if err is not None:
                raise err
    elif err is not None:
        raise err
    return items


def env_vars() -> dict[str, str]:
    out: dict[str, str] = {}
    for line in open(KEY_ENV, encoding="utf-8"):
        m = re.match(r"\s*(RESEND_API_KEY|EMAIL_PROVIDER|EMAILIT_API_KEY)=(.*)", line)
        if m:
            out[m.group(1)] = m.group(2).strip().strip('"').strip("'")
    return out


def fetch_emails(env: dict, days: int) -> list[dict]:
    if provider_of(env) != "emailit" and not env.get("RESEND_API_KEY"):
        sys.exit("RESEND_API_KEY em falta")
    cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).strftime("%Y-%m-%d")
    return recent_emails(env, cutoff + " 00:00:00", "vagasaude-maint")


_domain_cache: dict[str, bool] = {}


def domain_ok(domain: str) -> bool:
    if domain not in _domain_cache:
        ok = False
        for rtype in ("MX", "A"):
            try:
                res = subprocess.run(["dig", "+short", rtype, domain], capture_output=True, text=True, timeout=10)
            except Exception:
                ok = True  # na dúvida não marca
                break
            if res.stdout.strip():
                ok = True
                break
        _domain_cache[domain] = ok
    return _domain_cache[domain]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--days", type=int, default=30)
    args = ap.parse_args()

    emails = fetch_emails(env_vars(), args.days)
    last: dict[str, dict] = {}  # destinatário -> email mais recente
    for item in sorted(emails, key=lambda i: i["created_at"]):
        for to in item.get("to") or []:
            last[to.lower()] = item

    for site in SITES:
        path = f"/var/www/{site}/data/alerts.json"
        if not os.path.exists(path):
            continue
        with open(path, encoding="utf-8") as fh:
            raw = json.load(fh)
        alerts = raw if isinstance(raw, list) else raw.get("alerts", [])
        marked = cleared = 0
        for alert in alerts:
            if alert.get("status") == "unsubscribed":
                continue
            email = (alert.get("email") or "").lower()
            issue = alert.get("emailIssue")
            new_issue = None
            if "@" in email and not domain_ok(email.split("@", 1)[1]):
                new_issue = {"type": "invalid_domain", "at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                             "detail": email.split("@", 1)[1]}
            elif email in last:
                event = last[email].get("last_event")
                if event in BAD_EVENTS:
                    new_issue = {"type": BAD_EVENTS[event], "at": last[email]["created_at"][:19].replace(" ", "T") + "Z",
                                 "detail": (last[email].get("subject") or "")[:120]}
                elif event in GOOD_EVENTS and issue and issue.get("type") in ("bounce", "complaint"):
                    alert["emailIssue"] = None
                    cleared += 1
                    continue
            if new_issue and (not issue or issue.get("type") != new_issue["type"]):
                alert["emailIssue"] = new_issue
                marked += 1
        print(f"[alerts-email-issues] {site}: {marked} marcados, {cleared} limpos" + (" (dry-run)" if args.dry_run else ""))
        if args.dry_run or not (marked or cleared):
            continue
        st = os.stat(path)
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(raw, fh, ensure_ascii=False, indent=2)
        os.chmod(tmp, st.st_mode & 0o777)
        try:
            os.chown(tmp, st.st_uid, st.st_gid)
        except PermissionError:
            pass
        os.replace(tmp, path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
