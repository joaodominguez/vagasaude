import unittest

from sources.net_empregos import EXCERPT_HOLD_REASON, _hold_excerpt_only, _to_job, employer_apply_url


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


class EmployerApplyUrlTests(unittest.TestCase):
    def _job(self, title, company="GrandVision Portugal"):
        item = dict(ITEM, title=title, company=company, url="https://www.net-empregos.com/16358000/x/", source_id="16358000")
        return _to_job(item, {"description": "Procuramos optometrista para loja em centro comercial. Contrato a termo."})

    def test_multiopticas_optometrist_goes_to_careers_site(self):
        job = self._job("Optometrista/Ortoptista — Multiopticas Glicínias Plaza (substituição Licença Maternidade)")
        self.assertEqual(employer_apply_url(job), "https://grandvisioncarreiras.pt/optometrista/")

    def test_other_jobs_keep_net_empregos_link(self):
        self.assertIsNone(employer_apply_url(self._job("Enfermeiro(a) para lar em Lisboa", company="Anónimo")))
        self.assertIsNone(employer_apply_url(self._job("Técnico(a) de Audiologia - MultiOpticas Oeiras")))


if __name__ == "__main__":
    unittest.main()
