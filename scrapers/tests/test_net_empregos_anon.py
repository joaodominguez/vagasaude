import unittest

from sources.net_empregos import EXCERPT_HOLD_REASON, _hold_excerpt_only, _to_job


ITEM = {
    "title": "Enfermeiro(a) para lar em Lisboa",
    "company": "Anónimo",
    "place": "Lisboa",
    "url": "https://www.net-empregos.com/123/enfermeiro-a-para-lar-em-lisboa/",
    "source_id": "123",
}


class AnonymousTests(unittest.TestCase):
    def test_anonymous_with_full_description_is_published(self):
        job = _to_job(ITEM, {"description": "Lar em Lisboa procura enfermeiro(a) para turnos rotativos. Contrato sem termo."})
        self.assertIsNotNone(job)
        self.assertEqual(job.status, "published")
        self.assertIsNone(job.review_reason)

    def test_anonymous_excerpt_only_stays_on_hold(self):
        job = _to_job(ITEM, {"description": "Lar em Lisboa procura enfermeiro(a) para turnos rotativos..."})
        self.assertIsNotNone(job)
        _hold_excerpt_only([job], set())
        self.assertEqual(job.status, "pending_review")
        self.assertEqual(job.review_reason, EXCERPT_HOLD_REASON)


if __name__ == "__main__":
    unittest.main()
