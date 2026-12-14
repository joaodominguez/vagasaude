from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from typing import Any

# Deadlines beyond this limit are not real: some sources use placeholder dates for "open until filled"
# or contain typos (year 2926). They are sent as "no deadline": the job page shows no date and the
# JobPosting validThrough becomes last seen + 30 days.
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
    sector: str  # publico | privado | concertado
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
