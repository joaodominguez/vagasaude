#!/usr/bin/env python3
"""Google Indexing API para páginas de vagas (JobPosting).

Compara o sitemap de vagas da app (vagas visíveis) com as URLs já notificadas:
vagas novas → URL_UPDATED (mais recentes primeiro); vagas que saíram → URL_DELETED.
A 1.ª execução (sem estado) só regista a base atual, sem notificar.

Uso (no fim do run-scrapers.sh):
    python3 tools/indexing_notify.py \
        --sitemap http://127.0.0.1:3010/sitemap/jobs.xml \
        --state /var/www/vagasaude/data/indexing-state.json

Fila priorizada (BR, 2026-11-20): com a quota fixa de 200/dia, as vagas novas vão por pontuação
(clínica, sem gémeas/fonte rara, mais tempo de vida, mais recente), lida de /sitemap/jobs-meta.json
(mesmas vagas do jobs.xml: nunca noindex nem com prazo < 72 h). Os URL_DELETED só usam a quota que
sobra. Sem esse endpoint, cai para a ordem antiga (mais recentes primeiro).

Só vagas recentes (17/12/2026, diagnóstico de indexação de 15/12: o Googlebot só visitou 3 de 1026
vagas notificadas em 7 dias; vagas antigas gastavam a quota e ainda por cima eram «republicadas»):
um URL_UPDATED só sai para vagas que entraram no site há <= INDEXING_MAX_AGE_DAYS (por defeito 3;
teto fixo de 7, mesmo que a variável peça mais). A idade é a de firstSeenAt (publishedAt só se faltar).
Vagas que não estão no jobs-meta.json (= não estão no jobs.xml, ou seja noindex/excluídas) nunca saem,
e sem jobs-meta.json não sai nenhum URL_UPDATED (não há como saber a idade). URL_DELETED: inalterado.
Teste sem rede nem chave: python3 tools/indexing_notify.py --self-test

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
    """J3 (03/12 no ES; 07/12 aqui): os URL_DELETED só gastam a quota que não faz falta às vagas novas
    dos lotes seguintes do mesmo dia de quota; na última execução antes do reinício usam o que sobrar."""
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


def eligible(item: dict, now: datetime) -> bool:
    expires = parse_dt(item.get("expiresAt"))
    return not (expires and expires - now < MIN_LIFETIME)


# Só se notificam vagas que entraram no site há poucos dias; teto absoluto de 7.
HARD_MAX_AGE_DAYS = 7.0
DEFAULT_MAX_AGE_DAYS = 3.0


def max_age_days() -> float:
    try:
        value = float(os.environ.get("INDEXING_MAX_AGE_DAYS", DEFAULT_MAX_AGE_DAYS))
    except ValueError:
        value = DEFAULT_MAX_AGE_DAYS
    return min(max(value, 0.0), HARD_MAX_AGE_DAYS)


def fresh_enough(item: dict | None, now: datetime, max_days: float) -> bool:
    """A vaga entrou no site há <= max_days (firstSeenAt; publishedAt só se faltar)? Sem data: não."""
    if not item:
        return False
    entered = parse_dt(item.get("firstSeenAt")) or parse_dt(item.get("publishedAt"))
    if entered is None or entered > now + timedelta(hours=1):
        return False
    return (now - entered) <= timedelta(days=min(max_days, HARD_MAX_AGE_DAYS))


def self_test() -> int:
    now = datetime(2026, 12, 17, 12, 0, tzinfo=timezone.utc)

    def iso(**delta) -> str:
        return (now - timedelta(**delta)).isoformat()

    assert fresh_enough({"firstSeenAt": iso(hours=5)}, now, 3)
    assert fresh_enough({"firstSeenAt": iso(days=3)}, now, 3)
    assert not fresh_enough({"firstSeenAt": iso(days=3, hours=1)}, now, 3)
    # publishedAt antigo, mas entrou agora no site (republicada): conta firstSeenAt
    assert fresh_enough({"firstSeenAt": iso(hours=2), "publishedAt": iso(days=60)}, now, 3)
    # sem firstSeenAt: cai para publishedAt
    assert fresh_enough({"publishedAt": iso(days=1)}, now, 3)
    assert not fresh_enough({"publishedAt": iso(days=10)}, now, 3)
    # sem data, sem metadados, data no futuro: não
    assert not fresh_enough({}, now, 3) and not fresh_enough(None, now, 3)
    assert not fresh_enough({"firstSeenAt": (now + timedelta(days=2)).isoformat()}, now, 3)
    # teto de 7 dias mesmo que se peça mais
    assert fresh_enough({"firstSeenAt": iso(days=6)}, now, 30)
    assert not fresh_enough({"firstSeenAt": iso(days=8)}, now, 30)
    os.environ["INDEXING_MAX_AGE_DAYS"] = "99"
    assert max_age_days() == 7.0
    os.environ["INDEXING_MAX_AGE_DAYS"] = "x"
    assert max_age_days() == 3.0
    del os.environ["INDEXING_MAX_AGE_DAYS"]
    assert max_age_days() == 3.0
    print("[indexing] self-test OK")
    return 0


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
    parser.add_argument("--sitemap")
    parser.add_argument("--state")
    parser.add_argument("--meta", help="URL do jobs-meta.json (por defeito, ao lado do --sitemap)")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--self-test", action="store_true", help="testes locais, sem rede nem chave")
    args = parser.parse_args()
    if args.self_test:
        return self_test()
    if not args.sitemap or not args.state:
        parser.error("--sitemap e --state são obrigatórios")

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
    # 17/12: só vagas que entraram no site há <= 3 dias (teto 7) e que estão no jobs-meta (= jobs.xml,
    # nunca noindex). Sem jobs-meta não há como saber a idade: não se envia nenhum URL_UPDATED.
    max_days = max_age_days()
    stale = [u for u in candidates if not fresh_enough(meta.get(u), now_dt, max_days)]
    stale_set = set(stale)
    candidates = [u for u in candidates if u not in stale_set]
    new = sorted(candidates, key=lambda u: (priority(meta[u], now_dt), current[u]), reverse=True)
    # Remoções só com a quota que sobra depois das novas: o Google retira sozinho as páginas
    # noindex/404 no rastreio seguinte; a quota vale mais a descobrir vagas novas.
    gone = [u for u in notified if u not in current]
    # Reserva: sem ela a 1.ª execução do dia de quota gastava tudo e as vagas novas dos lotes
    # seguintes esperavam até ao dia seguinte (até ~18 h) para chegar ao Google Jobs.
    runs_left = runs_left_in_quota_day(float(os.environ.get("INDEXING_RUN_HOURS", "6")))
    reserve_per_run = int(os.environ.get("INDEXING_RESERVE_PER_RUN", "40"))
    max_deleted = deletions_allowed(budget, len(new), runs_left, reserve_per_run)
    plan = [(u, "URL_UPDATED") for u in new] + [(u, "URL_DELETED") for u in gone[:max_deleted]]
    print(
        f"[indexing] novas {len(new)}, removidas {len(gone)} (a enviar agora até {max_deleted}; "
        f"reserva {reserve_per_run}×{runs_left} execuções), quota restante hoje {budget}"
        f"{' (simulação)' if dry_run else ''}"
        f"{f', ignoradas por prazo < 72 h: {len(skipped)}' if skipped else ''}"
        f", ignoradas por idade > {max_days:g} dias, sem data ou fora do jobs-meta: {len(stale)}"
        f"{', fila priorizada' if meta else ', SEM jobs-meta: nenhuma vaga nova enviada'}"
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
