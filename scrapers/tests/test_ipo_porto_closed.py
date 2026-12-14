"""IPO Porto: vagas fechadas (listas de candidatos, anúncio digitalizado antigo) e nomes de PDF (14/12/2026)."""
import unittest
from datetime import date

from sources.ipo_porto import SCANNED_MAX_AGE_DAYS, _ad_pdf_links, _age_days, _has_candidate_lists, _page_date

UP = "https://ipoporto.pt/wpsite_2020/wp-content/uploads/2026"


def page(*pdfs: str, published: str = "11-12-2026") -> str:
    links = "".join(f'<a href="{UP}/{name}">{name}</a>' for name in pdfs)
    return f"<h1>Vaga</h1><p><strong>Data da publicação:</strong> {published}</p>{links}"


class IpoPortoClosedTests(unittest.TestCase):
    def test_candidate_lists_mean_closed(self):
        for name in ("07/LDAC.pdf", "07/LPAC_rectificada.pdf", "09/LDAE-4.pdf", "01/LPCF-RETIFICACAO_05.pdf"):
            self.assertTrue(_has_candidate_lists(page("07/ANUNCIO-PROC-012-2026.pdf", name)), name)

    def test_minutes_alone_is_still_open(self):
        self.assertFalse(_has_candidate_lists(page("11/Aviso-27888_2026_2.pdf", "11/ATA-No-1-FINAL.pdf")))

    def test_ad_pdf_names(self):
        self.assertEqual(len(_ad_pdf_links(page("07/AUNCIO-PROC-0122026.pdf", "07/ATA-No-1.pdf"))), 1)
        self.assertEqual(len(_ad_pdf_links(page("12/PROC-CI-013-2026-Call_TOGASPlus_VF2.pdf"))), 1)
        self.assertEqual(_ad_pdf_links(page("07/LDAC.pdf", "07/ATA-No-1.pdf")), [])

    def test_scanned_age(self):
        today = date(2026, 12, 14)
        self.assertEqual(_page_date(page(published="09-11-2026")), date(2026, 11, 9))
        self.assertGreater(_age_days(_page_date(page(published="09-11-2026")), today), SCANNED_MAX_AGE_DAYS)
        self.assertLessEqual(_age_days(_page_date(page(published="01-12-2026")), today), SCANNED_MAX_AGE_DAYS)
        self.assertEqual(_age_days(None, today), 0)  # sem data: fica retida, como antes


if __name__ == "__main__":
    unittest.main()
