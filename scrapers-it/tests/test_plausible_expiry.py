from datetime import datetime, timezone

from common.models import JobPayload, plausible_expiry

NOW = datetime(2026, 11, 28, tzinfo=timezone.utc)


def test_real_deadlines_kept():
    assert plausible_expiry("2026-12-21T23:59:00+00:00", NOW) == "2026-12-21T23:59:00+00:00"
    assert plausible_expiry("2027-11-30T23:59:00+00:00", NOW) == "2027-11-30T23:59:00+00:00"
    assert plausible_expiry(None, NOW) is None


def test_fake_deadlines_dropped():
    assert plausible_expiry("2040-12-31T23:59:00+00:00", NOW) is None
    assert plausible_expiry("2926-11-27T23:59:00+00:00", NOW) is None
    assert plausible_expiry("2035-12-17T23:59:00+00:00", NOW) is None


def test_to_dict_applies_rule():
    job = JobPayload(title="t", company="c", location_district="Trentino-Alto Adige", location_concelho=None,
                     profession="Infermieristica", specialty=None, sector="pubblico", contract_type=None,
                     description="d", requirements=None, salary=None, application_url="https://x", source="inpa",
                     source_id="inpa-1", published_at=None, expires_at="2040-12-31T23:59:00+00:00")
    assert job.to_dict()["expires_at"] is None
