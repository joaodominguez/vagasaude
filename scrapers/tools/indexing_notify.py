#!/usr/bin/env python3
"""Google Indexing API para páginas de vagas (JobPosting).

Compara o sitemap de vagas da app (vagas visíveis) com as URLs já notificadas:
vagas novas → URL_UPDATED (mais recentes primeiro); vagas que saíram → URL_DELETED.
A 1.ª execução (sem estado) só regista a base atual, sem notificar.

Uso (no fim do run-scrapers.sh):
    python3 tools/indexing_notify.py \
        --sitemap http://127.0.0.1:3012/sitemap/jobs.xml \
        --state /var/www/vacantessalud/data/indexing-state.json

Fila priorizada (ES, 2026-11-20): com a quota fixa de 200/dia, as vagas novas vão por pontuação
(clínica, sem gémeas/fonte rara, mais tempo de vida, mais recente; vagas sindicadas — SNE «Empresa
anunciante», ~24 % — com penalização forte), lida de /sitemap/jobs-meta.json
(mesmas vagas do jobs.xml: nunca noindex nem com prazo < 72 h). Os URL_DELETED só usam a quota que
sobra. Sem esse endpoint, cai para a ordem antiga (mais recentes primeiro).

Só frescas (17/12): só se notificam vagas que entraram no site há <= INDEXING_MAX_AGE_DAYS (por
defeito 3; teto absoluto 7), contadas desde firstSeenAt (1.ª vez vista; fallback publishedAt). A
API não acelera o rastreio de vagas antigas (diagnóstico 15/12) e a fila de ~1450 antigas só gastava
quota. Só entram URLs que estão no jobs-meta.json (= jobs.xml, nunca noindex); sem metadados ou sem
data a vaga NÃO é enviada. URL_DELETED mantém-se como antes (só quota que sobra).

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


def runs_left_in_quota_day(run_hours: float, now: datetime | None = None) -> int:
    """Execuções do run-scrapers.sh que ainda faltam antes de o Google reiniciar a quota."""
    try:
        from zoneinfo import ZoneInfo

        tz = ZoneInfo("America/Los_Angeles")
    except Exception:  # noqa: BLE001
        tz = timezone(timedelta(hours=-8))
    local = (now or datetime.now(timezone.utc)).astimezone(tz)
    midnight = datetime.combine(local.date() + timedelta(days=1), datetime.min.time(), tzinfo=tz)
    hours_left = (midnight - local).total_seconds() / 3600
    return max(0, int(hours_left // run_hours))


def deletions_allowed(budget: int, new_count: int, runs_left: int, reserve_per_run: int) -> int:
    """J3 (03/12): os URL_DELETED só gastam a quota que não faz falta às vagas novas dos lotes
    seguintes do mesmo dia de quota; na última execução antes do reinício usam o que sobrar."""
    return max(0, budget - new_count - reserve_per_run * runs_left)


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
SYNDICATED_PENALTY = 6.0  # fontes sindicadas (SNE) só passam à frente de vagas fracas (nunca de clínicas únicas)
ASSUMED_LIFETIME_DAYS = 30  # sem prazo na fonte: o validThrough da página é "visto + 30 dias"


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


def read_meta(url: str) -> dict[str, dict]:
    """URL → metadados da vaga (vazio se o endpoint não existir: ordem antiga)."""
    try:
        response = httpx.get(url, timeout=60)
        response.raise_for_status()
        return {item["url"]: item for item in response.json().get("jobs", [])}
    except Exception as exc:  # noqa: BLE001 — a fila funciona sem prioridades
        print(f"[indexing] sem metadados de prioridade ({exc.__class__.__name__}); ordem por data")
        return {}


def priority(item: dict, now: datetime) -> float:
    """Maior = enviar primeiro. Novas, clínicas, únicas/fonte rara, com mais tempo de vida."""
    score = 0.0
    if item.get("clinical"):
        score += 4.0
    if item.get("syndicated"):
        score -= SYNDICATED_PENALTY  # SNE: já está em muitos portais e sem nome de empresa
    siblings = int(item.get("siblings") or 1)
    score += 2.0 if siblings == 1 else 1.0 if siblings <= 3 else 0.0
    if int(item.get("sourceCount") or 1_000_000) <= 150:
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


MAX_AGE_DAYS_DEFAULT = 3
MAX_AGE_DAYS_CAP = 7


def max_age_days() -> float:
    try:
        value = float(os.environ.get("INDEXING_MAX_AGE_DAYS", MAX_AGE_DAYS_DEFAULT))
    except ValueError:
        value = MAX_AGE_DAYS_DEFAULT
    return min(max(value, 0.0), MAX_AGE_DAYS_CAP)


def is_fresh(item: dict | None, now: datetime, max_days: float) -> bool:
    """Entrou no site há <= max_days (1.ª vez vista; fallback data de publicação). Sem dados: não."""
    if not item:
        return False
    entered = parse_dt(item.get("firstSeenAt")) or parse_dt(item.get("publishedAt"))
    if entered is None or entered > now:
        return False
    return (now - entered).total_seconds() <= max_days * 86400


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
    print(f"  SNE/sindicadas: {sum(1 for i in items if i.get('syndicated'))}")
    print(f"  fonte pequena (<=150): {sum(1 for i in items if int(i.get('sourceCount') or 1_000_000) <= 150)}")
    print("  por fonte: " + ", ".join(f"{k or '?'}={v}" for k, v in Counter(i.get('source') for i in items).most_common(12)))
    print("  por profissão: " + ", ".join(f"{k or '?'}={v}" for k, v in Counter(i.get('profession') for i in items).most_common(8)))
    rest = [meta.get(u, {}) for u in new]
    print(f"  fila toda: clínicas {sum(1 for i in rest if i.get('clinical'))}, SNE {sum(1 for i in rest if i.get('syndicated'))} de {len(rest)}")


def self_test() -> int:
    now = datetime(2026, 12, 17, 12, 0, tzinfo=timezone.utc)
    iso = lambda days: (now - timedelta(days=days)).isoformat()  # noqa: E731
    assert is_fresh({"firstSeenAt": iso(0.5)}, now, 3)
    assert is_fresh({"firstSeenAt": iso(2.9)}, now, 3)
    assert not is_fresh({"firstSeenAt": iso(3.1)}, now, 3)
    assert not is_fresh({"firstSeenAt": iso(10)}, now, 3)
    # firstSeenAt manda sobre publishedAt (fonte que «republica» uma vaga antiga)
    assert is_fresh({"firstSeenAt": iso(1), "publishedAt": iso(60)}, now, 3)
    assert not is_fresh({"firstSeenAt": iso(8), "publishedAt": iso(0)}, now, 3)
    # fallback para publishedAt; sem datas ou sem metadados: não envia; futuro: não envia
    assert is_fresh({"firstSeenAt": None, "publishedAt": iso(1)}, now, 3)
    assert not is_fresh({}, now, 3) and not is_fresh(None, now, 3)
    assert not is_fresh({"firstSeenAt": (now + timedelta(days=1)).isoformat()}, now, 3)
    # teto de 7 dias mesmo com env maior
    os.environ["INDEXING_MAX_AGE_DAYS"] = "30"
    assert max_age_days() == 7
    os.environ["INDEXING_MAX_AGE_DAYS"] = "x"
    assert max_age_days() == 3
    os.environ.pop("INDEXING_MAX_AGE_DAYS")
    assert max_age_days() == 3
    print("[indexing] self-test OK")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--sitemap", required=True)
    parser.add_argument("--state", required=True)
    parser.add_argument("--meta", help="URL do jobs-meta.json (por defeito, ao lado do --sitemap)")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--self-test", action="store_true", help="corre os testes da regra «só frescas» e sai")
    parser.add_argument("--simulate", type=int, metavar="N", help="mostra a composição das primeiras N da fila e sai (não envia nem grava)")
    args = parser.parse_args()
    if args.self_test:
        return self_test()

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

    meta = read_meta(args.meta or meta_url_for(args.sitemap))
    now_dt = datetime.now(timezone.utc)
    candidates = [u for u in current if u not in notified]
    skipped = [u for u in candidates if u in meta and not eligible(meta[u], now_dt)]
    skipped_set = set(skipped)
    candidates = [u for u in candidates if u not in skipped_set]
    # Só vagas frescas (<= 3 dias, teto 7) e presentes no jobs-meta (= jobs.xml, indexáveis).
    max_days = max_age_days()
    stale = [u for u in candidates if not is_fresh(meta.get(u), now_dt, max_days)]
    stale_set = set(stale)
    candidates = [u for u in candidates if u not in stale_set]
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
    # Reserva: sem ela a 1.ª execução do dia de quota gastava tudo e as vagas novas dos lotes
    # seguintes esperavam até ao dia seguinte (até ~18 h) para chegar ao Google Jobs.
    gone = [u for u in notified if u not in current]
    runs_left = runs_left_in_quota_day(float(os.environ.get("INDEXING_RUN_HOURS", "6")))
    reserve_per_run = int(os.environ.get("INDEXING_RESERVE_PER_RUN", "40"))
    max_deleted = deletions_allowed(budget, len(new), runs_left, reserve_per_run)
    plan = [(u, "URL_UPDATED") for u in new] + [(u, "URL_DELETED") for u in gone[:max_deleted]]
    print(
        f"[indexing] novas {len(new)}, removidas {len(gone)} (a enviar agora até {max_deleted}; "
        f"reserva {reserve_per_run}×{runs_left} execuções), quota restante hoje {budget}"
        f"{' (simulação)' if dry_run else ''}"
        f"{f', ignoradas por prazo < 72 h: {len(skipped)}' if skipped else ''}"
        f", ignoradas por > {max_days:g} dias ou sem metadados: {len(stale)}"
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
