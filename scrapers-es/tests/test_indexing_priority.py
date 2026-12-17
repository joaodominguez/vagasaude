"""Fila da Indexing API ES: prioridade das vagas novas e regra das 72 h."""
from __future__ import annotations

import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))

import indexing_notify as ix  # noqa: E402

NOW = datetime(2026, 11, 20, 12, 0, tzinfo=timezone.utc)


def iso(delta_days: float) -> str:
    return (NOW + timedelta(days=delta_days)).isoformat()


def job(**kw):
    base = dict(clinical=True, syndicated=False, siblings=1, sourceCount=50, expiresAt=None,
                firstSeenAt=iso(-0.2), publishedAt=iso(-0.2))
    base.update(kw)
    return base


def test_clinical_unique_new_long_lived_comes_first():
    best = job(expiresAt=iso(20))
    worse = [
        job(clinical=False),                      # administrativa
        job(siblings=40, sourceCount=900),        # 40 gémeas, fonte grande
        job(expiresAt=iso(4)),                    # vida curta
        job(firstSeenAt=iso(-30), publishedAt=iso(-30)),  # antiga
    ]
    for item in worse:
        assert ix.priority(best, NOW) > ix.priority(item, NOW)


def test_syndicated_sne_goes_after_unique_sources():
    sne = job(syndicated=True, siblings=1, sourceCount=900, expiresAt=iso(20))
    for other in (job(clinical=True, sourceCount=800), job(clinical=False, siblings=1, sourceCount=50)):
        assert ix.priority(other, NOW) > ix.priority(sne, NOW)


def test_no_deadline_assumes_thirty_days():
    assert ix.priority(job(expiresAt=None), NOW) == ix.priority(job(expiresAt=iso(30)), NOW)


def test_under_72h_is_not_eligible():
    assert not ix.eligible(job(expiresAt=iso(2.9)), NOW)
    assert not ix.eligible(job(expiresAt=iso(-3)), NOW)   # prazo já passado
    assert ix.eligible(job(expiresAt=iso(3.1)), NOW)
    assert ix.eligible(job(expiresAt=None), NOW)


def test_meta_url_next_to_sitemap():
    assert ix.meta_url_for("http://127.0.0.1:3012/sitemap/jobs.xml") == "http://127.0.0.1:3012/sitemap/jobs-meta.json"


def test_reserva_para_os_lotes_seguintes():
    from datetime import datetime, timezone

    from tools.indexing_notify import deletions_allowed, runs_left_in_quota_day

    # Lotes às :25 de 00/06/12/18 UTC; a quota reinicia à meia-noite do Pacífico (08:00 UTC no inverno).
    assert runs_left_in_quota_day(6, datetime(2026, 12, 3, 12, 25, tzinfo=timezone.utc)) == 3
    assert runs_left_in_quota_day(6, datetime(2026, 12, 3, 18, 25, tzinfo=timezone.utc)) == 2
    assert runs_left_in_quota_day(6, datetime(2026, 12, 4, 0, 25, tzinfo=timezone.utc)) == 1
    assert runs_left_in_quota_day(6, datetime(2026, 12, 4, 6, 25, tzinfo=timezone.utc)) == 0
    assert deletions_allowed(200, 119, 3, 40) == 0  # 1.ª execução: guarda 120 para as novas da tarde/noite
    assert deletions_allowed(200, 30, 3, 40) == 50
    assert deletions_allowed(70, 30, 0, 40) == 40  # última execução antes do reinício: usa o resto
    assert deletions_allowed(10, 30, 0, 40) == 0


def test_fresh_jobs_go_before_old_backlog_even_if_clinical():
    old_clinical = job(clinical=True, firstSeenAt=iso(-20), publishedAt=iso(-20), expiresAt=iso(25))
    new_admin = job(clinical=False, siblings=40, sourceCount=900, firstSeenAt=iso(-1), publishedAt=iso(-1))
    assert ix.priority(old_clinical, NOW) > ix.priority(new_admin, NOW)  # a pontuação sozinha punha a antiga à frente
    assert ix.queue_key(new_admin, NOW) > ix.queue_key(old_clinical, NOW)


def test_fresh_window_is_three_days_and_score_orders_inside_each_group():
    assert ix.is_fresh(job(firstSeenAt=iso(-2.9), publishedAt=iso(-2.9)), NOW)
    assert not ix.is_fresh(job(firstSeenAt=iso(-3.1), publishedAt=iso(-3.1)), NOW)
    assert not ix.is_fresh(job(firstSeenAt=None, publishedAt=None), NOW)
    a, b = job(clinical=True), job(clinical=False)
    assert ix.queue_key(a, NOW) > ix.queue_key(b, NOW)


def test_fresh_sne_goes_before_old_backlog_but_after_fresh_unique_jobs():
    sne_new = job(syndicated=True, sourceCount=900, firstSeenAt=iso(-0.5), publishedAt=iso(-0.5))
    old_clinical = job(clinical=True, firstSeenAt=iso(-20), publishedAt=iso(-20))
    new_unique = job(clinical=True, firstSeenAt=iso(-1), publishedAt=iso(-1))
    assert ix.is_fresh(sne_new, NOW)
    assert ix.queue_key(sne_new, NOW) > ix.queue_key(old_clinical, NOW)
    assert ix.queue_key(new_unique, NOW) > ix.queue_key(sne_new, NOW)
