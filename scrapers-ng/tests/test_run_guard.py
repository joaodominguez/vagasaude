"""run.py: empty-run guard, --dump / --dry-run never call the ingest API, notices handling."""
import json

import pytest

import run
from common.models import BaseScraper, JobPayload


def job(i=1):
    return JobPayload(title=f"Staff Nurse {i}", company="X", location_district="Lagos", location_concelho=None,
                      profession="Nursing & Midwifery", specialty=None, sector="private", contract_type=None,
                      description="d", requirements=None, salary=None, application_url="https://x/1", source="fake",
                      source_id=f"fake-{i}", published_at=None)


class Full(BaseScraper):
    slug, name = "full", "Full"
    last_listings_complete = True

    def fetch(self):
        return [job(1), job(2)]


class Empty(BaseScraper):
    slug, name = "empty", "Empty"

    def fetch(self):
        return []


class Partial(BaseScraper):
    slug, name = "partial", "Partial"
    last_listings_complete = False

    def fetch(self):
        return [job(1)]


class Notices(BaseScraper):
    slug, name, kind = "notices", "Notices", "notices"

    def fetch_notices(self):
        return [{"source_id": "n1", "title": "t"}]


class EmptyNotices(Notices):
    slug = "emptynotices"

    def fetch_notices(self):
        return []


class Boom(BaseScraper):
    slug, name = "boom", "Boom"

    def fetch(self):
        raise RuntimeError("blocked")


@pytest.fixture
def calls(monkeypatch):
    log = {"jobs": [], "notices": [], "reports": []}
    monkeypatch.setattr(run, "SCRAPERS", {c.slug: c for c in (Full, Empty, Partial, Notices, EmptyNotices, Boom)})
    monkeypatch.setattr(run, "ingest_jobs", lambda slug, jobs, **kw: log["jobs"].append((slug, len(jobs), kw)) or {"created": len(jobs)})
    monkeypatch.setattr(run, "ingest_notices", lambda slug, n, **kw: log["notices"].append((slug, len(n), kw)) or {"created": len(n)})
    monkeypatch.setattr(run, "report_scraper_run", lambda payload: log["reports"].append(payload))
    return log


def test_empty_run_is_not_ingested(calls):
    result = run.run_source("empty")
    assert calls["jobs"] == []  # nothing sent, so expireMissing can never wipe existing jobs
    assert result["status"] == "ok" and result["found"] == 0 and result["skipped_ingest"] is True
    assert calls["reports"] and calls["reports"][0]["found"] == 0  # the run is still reported


def test_empty_notices_not_ingested(calls):
    assert run.run_source("emptynotices")["skipped_ingest"] is True
    assert calls["notices"] == []


def test_normal_run_ingests_with_expire_missing(calls):
    run.run_source("full")
    assert calls["jobs"] == [("full", 2, {"expire_missing": True, "authoritative": False})]


def test_incomplete_listing_keeps_jobs_alive(calls):
    run.run_source("partial")
    assert calls["jobs"][0][2]["expire_missing"] is False


def test_notices_go_to_recruitment_endpoint(calls):
    run.run_source("notices")
    assert calls["notices"] and calls["jobs"] == []


def test_dry_run_and_dump_never_ingest(calls, tmp_path):
    run.run_source("full", dry_run=True)
    run.run_source("full", dry_run=True, dump_dir=tmp_path)
    run.run_source("notices", dump_dir=tmp_path)
    run.run_source("full", dump_dir=tmp_path)
    assert calls["jobs"] == [] and calls["notices"] == [] and calls["reports"] == []
    data = json.loads((tmp_path / "full.json").read_text())
    assert data["source"] == "full" and len(data["jobs"]) == 2 and data["jobs"][0]["sector"] == "private"
    ndata = json.loads((tmp_path / "notices.json").read_text())
    assert ndata["kind"] == "notices" and ndata["notices"][0]["source_id"] == "n1"


def test_error_is_reported_not_raised(calls):
    result = run.run_source("boom")
    assert result["status"] == "error" and calls["reports"][0]["status"] == "error"
    assert calls["jobs"] == []
