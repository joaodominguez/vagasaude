#!/usr/bin/env python3
"""Google Indexing API para páginas de vagas (JobPosting).

Compara o sitemap de vagas da app (vagas visíveis) com as URLs já notificadas:
vagas novas → URL_UPDATED; vagas que saíram → URL_DELETED. A 1.ª execução (sem estado) só regista
a base atual, sem notificar.

Priority of the new ones (see PRIORITY_SOURCES): schools' own vacancies first, then universities, then NGOs. A fonte de cada URL vem do jobs-meta.json (o mesmo que o IndexNow lê),
derivado do --sitemap (…/jobs.xml → …/jobs-meta.json) ou dado em --meta; sem ele (indisponível), a
ordem é só «mais recentes primeiro» e nenhum URL_DELETED é enviado nessa execução. O jobs-meta traz também
`excluded`: URLs vivos fora do sitemap por fonte (ex.: letuelezioni), que NÃO são tratados como removidos.

Uso (no fim do run-scrapers.sh):
    python3 tools/indexing_notify.py \
        --sitemap http://127.0.0.1:3019/sitemap/jobs.xml \
        --state /var/www/schooljobs/data/indexing-state.json

Credenciais: GOOGLE_INDEXING_KEY = JSON da conta de serviço (proprietária da
propriedade no Search Console). Sem chave corre em simulação (--dry-run implícito).
Quota: INDEXING_DAILY_QUOTA pedidos/dia (por defeito 100; o projeto tem 200 no total).
O Google reinicia a quota à meia-noite do Pacífico (America/Los_Angeles), não em UTC:
o contador local usa o mesmo dia, senão as execuções da madrugada (UTC) recebem 429.
"""
from __future__ import annotations

import argparse
import json
import os
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path


# Grupos de prioridade (menor = primeiro). Fontes por prefixo ou nome exato; o resto fica em OTHER_PRIORITY.
PRIORITY_PREFIXES: tuple[tuple[str, int], ...] = ()
PRIORITY_SOURCES: dict[str, int] = {
    "charterhouse": 0,
    "grange": 0,
    "aun": 1,
    "nile": 1,
    "unicef_ng": 2,
    "reliefweb_ng": 2,
    "plan_ng": 2,
}
OTHER_PRIORITY = 3

ENDPOINT = "https://indexing.googleapis.com/v3/urlNotifications:publish"
SCOPE = "https://www.googleapis.com/auth/indexing"


def quota_day() -> str:
    """Dia da quota do Google (meia-noite do Pacífico)."""
    try:
        from zoneinfo import ZoneInfo

        tz = ZoneInfo("America/Los_Angeles")
    except Exception:  # noqa: BLE001 — sem base de fusos: PST fixo (erro máx. 1 h no verão)
        tz = timezone(timedelta(hours=-8))
    return datetime.now(tz).date().isoformat()


def read_sitemap(url: str) -> dict[str, str]:
    """URL → lastmod do sitemap de vagas."""
    import httpx  # import tardio: os testes das funções puras não precisam dele

    xml = httpx.get(url, timeout=60).text
    entries: dict[str, str] = {}
    for block in re.findall(r"<url>(.*?)</url>", xml, re.S):
        loc = re.search(r"<loc>([^<]+)</loc>", block)
        if not loc:
            continue
        lastmod = re.search(r"<lastmod>([^<]+)</lastmod>", block)
        entries[loc.group(1).strip()] = lastmod.group(1).strip() if lastmod else ""
    if not entries:
        raise RuntimeError(f"sitemap sem URLs: {url}")
    return entries


def source_priority(source: str | None) -> int:
    """Grupo de prioridade de uma fonte (0 = mais urgente)."""
    source = (source or "").strip()
    for prefix, rank in PRIORITY_PREFIXES:
        if source.startswith(prefix):
            return rank
    return PRIORITY_SOURCES.get(source, OTHER_PRIORITY)


def meta_url_for(sitemap: str) -> str | None:
    """…/jobs.xml → …/jobs-meta.json; outro formato → None."""
    return sitemap[: -len("jobs.xml")] + "jobs-meta.json" if sitemap.endswith("/jobs.xml") else None


def read_meta(url: str) -> tuple[dict[str, str], set[str]]:
    """jobs-meta.json → (URL → fonte, URLs vivos excluídos do sitemap por fonte)."""
    import httpx

    data = httpx.get(url, timeout=60).json()
    sources = {j["url"]: j.get("source", "") for j in data.get("jobs", []) if j.get("url")}
    return sources, set(data.get("excluded", []))


def order_new(urls, lastmods: dict[str, str], sources: dict[str, str]) -> list[str]:
    """Novas por grupo de prioridade; dentro do grupo, lastmod mais recente primeiro (estável)."""
    by_recent = sorted(urls, key=lambda u: lastmods.get(u, ""), reverse=True)
    return sorted(by_recent, key=lambda u: source_priority(sources.get(u)))


def load_state(path: Path) -> dict | None:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def save_state(path: Path, state: dict) -> None:
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(state, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, path)


def authorized_session(key_path: str):
    # Import tardio: só necessário quando há chave (google-auth + requests).
    from google.auth.transport.requests import AuthorizedSession
    from google.oauth2 import service_account

    credentials = service_account.Credentials.from_service_account_file(
        key_path, scopes=[SCOPE]
    )
    return AuthorizedSession(credentials)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--sitemap", required=True)
    parser.add_argument("--state", required=True)
    parser.add_argument("--meta", help="jobs-meta.json (por defeito derivado do --sitemap); 'none' desliga")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    key_path = os.environ.get("GOOGLE_INDEXING_KEY", "")
    dry_run = args.dry_run or not (key_path and Path(key_path).is_file())
    quota = int(os.environ.get("INDEXING_DAILY_QUOTA", "100"))
    today = quota_day()
    now = datetime.now(timezone.utc).isoformat()

    current = read_sitemap(args.sitemap)
    state_path = Path(args.state)
    state = load_state(state_path)
    if state is None:
        # Base inicial: o Google já conhece estas vagas; só as seguintes são notificadas.
        if not dry_run:
            save_state(state_path, {"notified": {u: now for u in current}, "day": today, "used": 0})
        print(f"[indexing] base inicial: {len(current)} URLs{' (simulação)' if dry_run else ' registadas'}")
        return 0

    notified: dict[str, str] = state.get("notified", {})
    if state.get("day") != today:
        state["day"], state["used"] = today, 0
    budget = max(0, quota - int(state.get("used", 0)))

    meta_url = None if args.meta == "none" else (args.meta or meta_url_for(args.sitemap))
    sources: dict[str, str] = {}
    excluded: set[str] = set()
    meta_ok = False
    if meta_url:
        try:
            sources, excluded = read_meta(meta_url)
            meta_ok = True
        except Exception as exc:  # noqa: BLE001 — sem meta: ordem simples, sem apagar nada
            print(f"[indexing] jobs-meta indisponível ({exc}): sem prioridade por tipo e sem URL_DELETED")
    new = order_new([u for u in current if u not in notified], current, sources)
    # Fora do sitemap por fonte ≠ removida: a página continua viva e indexável. Sem meta não se sabe.
    gone = [u for u in notified if u not in current and u not in excluded] if meta_ok or not meta_url else []
    plan = [(u, "URL_UPDATED") for u in new] + [(u, "URL_DELETED") for u in gone]
    print(
        f"[indexing] novas {len(new)}, removidas {len(gone)}, quota restante hoje {budget}"
        f"{' (simulação)' if dry_run else ''}"
    )
    if dry_run or not plan or budget == 0:
        return 0

    session = authorized_session(key_path)
    sent = errors = 0
    exhausted = False
    for url, kind in plan[:budget]:
        response = session.post(ENDPOINT, json={"url": url, "type": kind}, timeout=30)
        if response.status_code == 429:
            print("[indexing] quota da API esgotada (429)")
            exhausted = True
            break
        if response.status_code >= 400:
            errors += 1
            print(f"[indexing] {kind} {url}: HTTP {response.status_code} {response.text[:160]}")
            if errors >= 5:
                break
            continue
        sent += 1
        if kind == "URL_UPDATED":
            notified[url] = now
        else:
            notified.pop(url, None)
    state["notified"] = notified
    # Com 429 não vale a pena tentar de novo até o Google reiniciar a quota.
    state["used"] = quota if exhausted else int(state.get("used", 0)) + sent
    save_state(state_path, state)
    print(f"[indexing] enviados {sent} pedidos ({errors} erros)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
