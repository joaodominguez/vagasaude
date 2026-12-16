"""Vagas enviadas diretamente pelas empresas (por email) — fonte `parceiros` (16/12/2026).

Primeira: EssilorLuxottica (MultiOpticas), que não publica as vagas das lojas em nenhuma página de
recrutamento e pediu para as enviar por email. OK do utilizador: «ok, cria a fonte parceiros já e publica».

As vagas vivem em `parceiros.json` (ao lado deste ficheiro; env `PARCEIROS_FILE` para outro caminho), com o
texto tal como a empresa o enviou. Regras:
- nada só com título/excerto: descrição ≥150 caracteres e sem email mascarado, senão a vaga não sai;
- campos obrigatórios em falta → a vaga não sai (e é registado no log);
- `until` (opcional, AAAA-MM-DD): data-limite dada pela empresa; depois disso a vaga deixa de sair e o site
  expira-a. Sem `until`, a vaga fica até ser retirada do ficheiro (quando a empresa avisar que fechou).
- ficheiro ilegível → erro (o run.py não ingere nem expira nada desta fonte nessa corrida).
"""
from __future__ import annotations

import json
import os
import re
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

from common.models import BaseScraper, JobPayload

MIN_DESCRIPTION_CHARS = 150
_DEFAULT_FILE = Path(__file__).with_name("parceiros.json")
_MASKED_EMAIL_RE = re.compile(r"-{2,}\s*@\s*-{2,}|\*{2,}@|@\*{2,}|\[email[^\]]*protected\]", re.I)
_REQUIRED = ("id", "partner", "title", "company", "district", "profession", "sector", "description", "application_url", "published_at")
_SECTORS = {"publico", "privado", "ipss"}


def load_entries(path: Path | None = None) -> list[dict[str, Any]]:
    path = path or Path(os.environ.get("PARCEIROS_FILE") or _DEFAULT_FILE)
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, list):
        raise ValueError(f"{path}: esperava uma lista de vagas")
    return data


def problem(entry: dict[str, Any], today: date) -> str | None:
    """Motivo para a vaga não sair (None = publicável)."""
    missing = [k for k in _REQUIRED if not str(entry.get(k) or "").strip()]
    if missing:
        return f"campos em falta: {', '.join(missing)}"
    if entry["sector"] not in _SECTORS:
        return f"sector inválido: {entry['sector']}"
    description = " ".join(str(entry["description"]).split())
    if len(description) < MIN_DESCRIPTION_CHARS:
        return f"descrição curta ({len(description)} caracteres)"
    if _MASKED_EMAIL_RE.search(description):
        return "email mascarado na descrição"
    if not str(entry["application_url"]).startswith("https://"):
        return "application_url sem https"
    until = entry.get("until")
    if until:
        try:
            if date.fromisoformat(until) < today:
                return f"prazo passou ({until})"
        except ValueError:
            return f"until inválido: {until}"
    return None


def to_payload(entry: dict[str, Any], slug: str) -> JobPayload:
    until = entry.get("until")
    return JobPayload(
        title=entry["title"].strip()[:200],
        company=entry["company"].strip(),
        location_district=entry["district"].strip(),
        location_concelho=(entry.get("concelho") or None),
        profession=entry["profession"].strip(),
        specialty=entry.get("specialty") or None,
        sector=entry["sector"],
        contract_type=entry.get("contract_type") or None,
        description=entry["description"].strip()[:8000],
        requirements=None,
        salary=entry.get("salary") or None,
        application_url=entry["application_url"].strip(),
        source=slug,
        source_id=f"{entry['partner']}:{entry['id']}",
        published_at=entry["published_at"],
        expires_at=f"{until}T23:59:59+00:00" if until else None,
    )


class ParceirosScraper(BaseScraper):
    slug = "parceiros"
    name = "Vagas enviadas pelas empresas"
    last_listings_complete = False

    def fetch(self) -> list[JobPayload]:
        entries = load_entries()  # erro de leitura → exceção, nada expira
        today = datetime.now(timezone.utc).date()
        jobs: list[JobPayload] = []
        seen: set[str] = set()
        for entry in entries:
            reason = problem(entry, today)
            key = f"{entry.get('partner')}:{entry.get('id')}"
            if reason is None and key in seen:
                reason = "id repetido"
            if reason:
                print(f"[{self.slug}] {key}: fica de fora — {reason}")
                continue
            seen.add(key)
            jobs.append(to_payload(entry, self.slug))
        self.last_listings_complete = True
        print(f"[{self.slug}] {len(jobs)} de {len(entries)} vagas no ficheiro")
        return jobs
