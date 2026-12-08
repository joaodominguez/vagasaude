from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from typing import Any

# Scadenze oltre questo limite non sono vere: alcune fonti mettono date fittizie per "aperto fino a esaurimento"
# (inPA/ASUIT Trentino 31/12/2040) o refusi (anno 2926). Si mandano come "senza scadenza": la scheda non mostra
# la data e il validThrough del JobPosting diventa ultima volta vista + 30 giorni (28/11/2026).
MAX_DEADLINE_DAYS = 3 * 365


def plausible_expiry(value: str | None, now: datetime | None = None) -> str | None:
    if not value:
        return value
    try:
        when = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return value
    if when.tzinfo is None:
        when = when.replace(tzinfo=timezone.utc)
    now = now or datetime.now(timezone.utc)
    return value if (when - now).days <= MAX_DEADLINE_DAYS else None


@dataclass
class JobPayload:
    title: str
    company: str
    location_district: str
    location_concelho: str | None
    profession: str
    specialty: str | None
    sector: str  # pubblico | privato | accreditato
    contract_type: str | None
    description: str
    requirements: str | None
    salary: str | None
    application_url: str
    source: str
    source_id: str
    published_at: str | None
    expires_at: str | None = None
    status: str = "published"
    review_reason: str | None = None

    def to_dict(self) -> dict[str, Any]:
        data = asdict(self)
        data["expires_at"] = plausible_expiry(data["expires_at"])
        return data


class BaseScraper:
    slug: str
    name: str

    def fetch(self) -> list[JobPayload]:
        raise NotImplementedError
