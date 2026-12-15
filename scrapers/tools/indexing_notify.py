#!/usr/bin/env python3
"""Google Indexing API para páginas de vagas (JobPosting).

Compara o sitemap de vagas da app (vagas visíveis) com as URLs já notificadas:
vagas novas → URL_UPDATED (mais recentes primeiro); vagas que saíram → URL_DELETED.
A 1.ª execução (sem estado) só regista a base atual, sem notificar.

Uso (no fim do run-scrapers.sh):
    python3 tools/indexing_notify.py \
        --sitemap http://127.0.0.1:3014/sitemap/jobs.xml \
        --state /var/www/offertesanita/data/indexing-state.json

Fila priorizada (IT, 2026-11-20): com a quota fixa de 200/dia, as vagas novas vão por pontuação
(pública direta — ASL/AO e fontes regionais — primeiro, depois inPA/GU, depois privadas; clínica, única,
mais tempo de vida, mais recente; agências de trabalho temporário — Randstad — com penalização forte),
lida de /sitemap/jobs-meta.json (mesmas vagas do jobs.xml: nunca noindex nem com prazo < 72 h).
Os URL_DELETED só usam a quota que sobra.

Só se notificam vagas que entraram no site há <= 3 dias (INDEXING_MAX_AGE_DAYS, teto 7), medido por
firstSeenAt/publishedAt do jobs-meta.json; vagas sem metadados (fora do jobs.xml/noindex) ou sem o
endpoint não são enviadas. URL_DELETED e EXPIRED_UPDATED mantêm o comportamento anterior.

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

import httpx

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


# Vagas com prazo a menos de 72 h não gastam quota (o Google chega depois do fim) — o jobs.xml já as
# exclui; esta guarda repete a regra caso o meta venha de um sitemap mais antigo.
MIN_LIFETIME = timedelta(hours=72)
# Só se notificam vagas que entraram no site há poucos dias (diagnóstico 15/12: a fila com centenas de
# vagas antigas só gastava quota). INDEXING_MAX_AGE_DAYS (por defeito 3) nunca passa de 7.
DEFAULT_MAX_AGE_DAYS = 3.0
HARD_MAX_AGE_DAYS = 7.0
AGENCY_PENALTY = 6.0  # agências (Randstad): só passam à frente de vagas fracas
ASSUMED_LIFETIME_DAYS = 7  # sem prazo na fonte: o validThrough da página é "visto + 7 dias" (TTL)
# Fontes públicas agregadoras (a mesma vaga costuma existir nas fontes diretas e noutros portais).
AGGREGATOR_SOURCES = {"inpa", "gu-s4"}


def parse_dt(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def meta_url_for(sitemap_url: str) -> str:
    return re.sub(r"jobs\.xml(\?.*)?$", "jobs-meta.json", sitemap_url)


def read_meta(url: str) -> tuple[dict[str, dict], set[str] | None, set[str]]:
    """(URL → metadados da vaga, URLs de concursos públicos expirados há <= 90 dias).

    Metadados vazios se o endpoint não existir (ordem antiga). O 2.º valor é None quando o endpoint
    não responde ou é de uma versão sem a lista: nesse caso NENHUM URL_DELETED é enviado nesta
    execução (não se sabe que URLs estão na janela de 90 dias).
    """
    try:
        response = httpx.get(url, timeout=60)
        response.raise_for_status()
        data = response.json()
        expired = data.get("expiredIndexable")
        redirected = data.get("expiredRedirected")  # A5: concursos públicos > 90 dias → 301
        return (
            {item["url"]: item for item in data.get("jobs", [])},
            set(expired) if isinstance(expired, list) else None,
            set(redirected) if isinstance(redirected, list) else set(),
        )
    except Exception as exc:  # noqa: BLE001 — a fila funciona sem prioridades
        print(f"[indexing] sem metadados de prioridade ({exc.__class__.__name__}); ordem por data")
        return {}, None, set()


def priority(item: dict, now: datetime) -> float:
    """Maior = enviar primeiro. Pública direta/única, clínica, com mais tempo de vida, recente."""
    score = 0.0
    public = str(item.get("sector") or "").lower().startswith("pubbl")
    if public:
        score += 5.0 if item.get("source") in AGGREGATOR_SOURCES else 10.0  # direta > inPA/GU > privada (camadas)
    if item.get("agency"):
        score -= AGENCY_PENALTY
    if item.get("clinical"):
        score += 2.0
    siblings = int(item.get("siblings") or 1)
    score += 2.0 if siblings == 1 else 1.0 if siblings <= 3 else 0.0
    if int(item.get("sourceCount") or 1_000_000) <= 60:
        score += 1.0  # fonte pequena: conteúdo que o Google dificilmente vê noutro lado
    expires = parse_dt(item.get("expiresAt"))
    lifetime_days = (
        (expires - now).total_seconds() / 86400 if expires else ASSUMED_LIFETIME_DAYS
    )
    score += 2.0 * min(max(lifetime_days, 0.0), 30.0) / 30.0
    first_seen = parse_dt(item.get("firstSeenAt")) or parse_dt(item.get("publishedAt"))
    if first_seen:
        age_days = max((now - first_seen).total_seconds() / 86400, 0.0)
        score += 3.0 * (1.0 - min(age_days, 14.0) / 14.0)  # novas primeiro
    return score


def max_age_days() -> float:
    try:
        value = float(os.environ.get("INDEXING_MAX_AGE_DAYS", DEFAULT_MAX_AGE_DAYS))
    except ValueError:
        value = DEFAULT_MAX_AGE_DAYS
    return min(max(value, 0.0), HARD_MAX_AGE_DAYS)


def is_recent(item: dict, now: datetime, max_days: float) -> bool:
    """Entrou no site há <= max_days: firstSeenAt (1.ª vez vista), senão publishedAt. Sem data ou
    no futuro = não."""
    entered = parse_dt(item.get("firstSeenAt")) or parse_dt(item.get("publishedAt"))
    if entered is None or entered > now:
        return False
    return now - entered <= timedelta(days=max_days)


def eligible(item: dict, now: datetime) -> bool:
    expires = parse_dt(item.get("expiresAt"))
    return not (expires and expires - now < MIN_LIFETIME)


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


def report_simulation(new: list[str], meta: dict[str, dict], current: dict[str, str], n: int, now: datetime) -> None:
    """Composição das primeiras N vagas da fila (só leitura)."""
    from collections import Counter

    top = new[:n]
    items = [meta.get(u, {}) for u in top]
    print(f"[indexing] simulação: primeiras {len(top)} de {len(new)} novas")
    print(f"  clínicas: {sum(1 for i in items if i.get('clinical'))}")
    print(f"  únicas (sem gémeas): {sum(1 for i in items if int(i.get('siblings') or 1) == 1)}")
    print(f"  públicas: {sum(1 for i in items if str(i.get('sector') or '').lower().startswith('pubbl'))}")
    print(f"  agências: {sum(1 for i in items if i.get('agency'))}")
    print(f"  fonte pequena (<=150): {sum(1 for i in items if int(i.get('sourceCount') or 1_000_000) <= 150)}")
    print("  por fonte: " + ", ".join(f"{k or '?'}={v}" for k, v in Counter(i.get('source') for i in items).most_common(12)))
    print("  por profissão: " + ", ".join(f"{k or '?'}={v}" for k, v in Counter(i.get('profession') for i in items).most_common(8)))
    rest = [meta.get(u, {}) for u in new]
    print(f"  fila toda: clínicas {sum(1 for i in rest if i.get('clinical'))}, públicas {sum(1 for i in rest if str(i.get('sector') or '').lower().startswith('pubbl'))}, agências {sum(1 for i in rest if i.get('agency'))} de {len(rest)}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--sitemap", required=True)
    parser.add_argument("--state", required=True)
    parser.add_argument("--meta", help="URL do jobs-meta.json (por defeito, ao lado do --sitemap)")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--simulate", type=int, metavar="N", help="mostra a composição das primeiras N da fila e sai (não envia nem grava)")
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

    meta, expired_indexable, redirected_301 = read_meta(args.meta or meta_url_for(args.sitemap))
    now_dt = datetime.now(timezone.utc)
    candidates = [u for u in current if u not in notified]
    skipped = [u for u in candidates if u in meta and not eligible(meta[u], now_dt)]
    skipped_set = set(skipped)
    candidates = [u for u in candidates if u not in skipped_set]
    # Só vagas que entraram há <= 3 dias (máx. 7). Sem metadados da vaga (endpoint em baixo ou URL que
    # não está no jobs-meta, ou seja, fora do jobs.xml/noindex) não se envia nada de novo: sem prova
    # de que é recente e indexável. As antigas ficam por notificar (o Google rastreia-as pelo sitemap).
    max_days = max_age_days()
    too_old = [u for u in candidates if u in meta and not is_recent(meta[u], now_dt, max_days)]
    no_meta = [u for u in candidates if u not in meta]
    drop = set(too_old) | set(no_meta)
    candidates = [u for u in candidates if u not in drop]
    if meta:
        # Sem metadados de uma vaga (não devia acontecer): vai para o fim da fila de novas.
        new = sorted(
            candidates,
            key=lambda u: (priority(meta[u], now_dt) if u in meta else -1.0, current[u]),
            reverse=True,
        )
    else:
        new = sorted(candidates, key=lambda u: current[u], reverse=True)
    # Remoções só com a quota que sobra depois das novas: o Google retira sozinho as páginas
    # noindex/404 no rastreio seguinte; a quota vale mais a descobrir vagas novas.
    # Concursos públicos expirados há <= 90 dias continuam indexáveis (index,follow, sem JobPosting):
    # nunca URL_DELETED enquanto estiverem na janela. Sem a lista (endpoint em baixo/versão antiga) não
    # se remove nada. Cada um é notificado uma vez como URL_UPDATED (o Google vê o aviso «scaduto»).
    expired_notified: dict[str, str] = state.get("expired_notified", {})
    keep = expired_indexable or set()
    gone_all = [u for u in notified if u not in current]
    # A5: os que passam a 301 (> 90 dias) também não levam URL_DELETED: o Google segue o 301 ao rastrear.
    gone = (
        [u for u in gone_all if u not in keep and u not in redirected_301]
        if expired_indexable is not None
        else []
    )
    for u in gone_all:
        if u in redirected_301:
            notified.pop(u, None)
    protected = len(gone_all) - len(gone)
    expired_new = sorted(u for u in keep if u not in expired_notified and u not in current)
    plan = (
        [(u, "URL_UPDATED") for u in new]
        + [(u, "EXPIRED_UPDATED") for u in expired_new]
        + [(u, "URL_DELETED") for u in gone]
    )
    print(
        f"[indexing] novas {len(new)}, removidas {len(gone)}, quota restante hoje {budget}"
        f"{f', expirados <=90d protegidos: {protected}, a notificar: {len(expired_new)}' if expired_indexable is not None else ', lista de expirados indisponível: sem remoções'}"
        f"{' (simulação)' if dry_run else ''}"
        f"{f', ignoradas por prazo < 72 h: {len(skipped)}' if skipped else ''}"
        f", ignoradas por idade > {max_days:g} d: {len(too_old)}, sem metadados: {len(no_meta)}"
        f"{', fila priorizada' if meta else ''}"
    )
    if args.simulate:
        report_simulation(new, meta, current, args.simulate, now_dt)
        return 0
    if dry_run or not plan or budget == 0:
        return 0

    session = authorized_session(key_path)
    sent = errors = 0
    exhausted = False
    for url, kind in plan[:budget]:
        api_type = "URL_UPDATED" if kind == "EXPIRED_UPDATED" else kind
        response = session.post(ENDPOINT, json={"url": url, "type": api_type}, timeout=30)
        if response.status_code == 429:
            print("[indexing] quota da API esgotada (429)")
            exhausted = True
            break
        if response.status_code >= 400:
            errors += 1
            print(f"[indexing] {api_type} {url}: HTTP {response.status_code} {response.text[:160]}")
            if errors >= 5:
                break
            continue
        sent += 1
        if kind == "URL_UPDATED":
            notified[url] = now
        elif kind == "EXPIRED_UPDATED":
            expired_notified[url] = now
        else:
            notified.pop(url, None)
    state["notified"] = notified
    # Só guarda os que ainda estão na janela (os restantes saem do estado).
    state["expired_notified"] = (
        {u: t for u, t in expired_notified.items() if u in keep}
        if expired_indexable is not None
        else expired_notified
    )
    # Com 429 não vale a pena tentar de novo até o Google reiniciar a quota.
    state["used"] = quota if exhausted else int(state.get("used", 0)) + sent
    save_state(state_path, state)
    print(f"[indexing] enviados {sent} pedidos ({errors} erros)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
