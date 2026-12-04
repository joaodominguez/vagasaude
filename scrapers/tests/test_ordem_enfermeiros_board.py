"""Testes offline do parser das ofertas divulgadas pela Ordem dos Enfermeiros."""

from __future__ import annotations

import unittest
from datetime import date
from pathlib import Path

from common.normalize import DISTRICT_ALIASES
from sources.ordem_enfermeiros import (
    PAGE,
    OrdemEnfermeirosScraper,
    _to_payload,
    parse_ordem_enfermeiros,
)

FIXTURE = Path(__file__).resolve().parent / "fixtures" / "ordem-enfermeiros-ofertas.html"
TODAY = date(2026, 10, 20)
VALID = set(DISTRICT_ALIASES.values()) | {"Portugal"}


class OrdemEnfermeirosParseTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.items = parse_ordem_enfermeiros(FIXTURE.read_text(encoding="utf-8"), today=TODAY)

    def test_url_encoded(self) -> None:
        self.assertEqual(
            PAGE,
            "https://www.ordemenfermeiros.pt/divulga%C3%A7%C3%A3o-de-ofertas-de-emprego/",
        )

    def test_offers_parsed(self) -> None:
        self.assertGreater(len(self.items), 0)
        for item in self.items:
            self.assertIn(item["district"], VALID)
            self.assertGreater(len(item["description"]), 80)
            self.assertRegex(item["published_at"] or "", r"^\d{4}-\d{2}-\d{2}T00:00:00\+00:00$")
        # 20/08 fica fora da janela de 60 dias; cartaz só com imagem (14/10) é ignorado.
        dates = [i["published_at"][:10] for i in self.items]
        self.assertNotIn("2026-08-20", dates)
        self.assertNotIn("2026-10-14", dates)

    def test_known_offers(self) -> None:
        first = self.items[0]
        self.assertEqual(first["published_at"], "2026-10-18T00:00:00+00:00")
        self.assertEqual(first["company"], "Reabilitar em Casa")
        self.assertEqual(first["district"], "Lisboa")
        arganil = next(i for i in self.items if "Arganil" in i["company"])
        self.assertEqual(arganil["district"], "Coimbra")

    def test_cloudflare_emails_decoded(self) -> None:
        text = " ".join(i["description"] for i in self.items)
        self.assertNotIn("email protected", text)
        self.assertIn("@", text)

    def test_payload_sector(self) -> None:
        prison = next(i for i in self.items if "Prisional" in i["description"])
        job = _to_payload(prison, OrdemEnfermeirosScraper.slug)
        self.assertEqual(job.sector, "publico")
        self.assertEqual(job.location_district, "Setúbal")
        self.assertEqual(job.profession, "Enfermagem")


FIXTURE_DEZ = Path(__file__).resolve().parent / "fixtures" / "ordem-enfermeiros-ofertas-2026-12.html"


class OrdemEnfermeirosSeparadoresTest(unittest.TestCase):
    """04/12/2026: várias ofertas debaixo do mesmo «(Publicado a …)», separadas por «_____»."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.items = parse_ordem_enfermeiros(
            FIXTURE_DEZ.read_text(encoding="utf-8"), today=date(2026, 12, 4)
        )
        cls.by_company = {i["company"]: i for i in cls.items}

    def test_todas_as_ofertas(self) -> None:
        self.assertEqual(len(self.items), 5)

    def test_oferta_sem_data_herda_a_de_cima(self) -> None:
        loures = self.by_company["LouresCare Senior Residence"]
        self.assertEqual(loures["published_at"][:10], "2026-10-30")
        self.assertEqual(loures["concelho"], "Loures")
        self.assertEqual(loures["title"], "Enfermeiro/a em Part-time — Loures")
        barcelos = next(i for i in self.items if i["company"].startswith("CliPulsar"))
        self.assertEqual(barcelos["published_at"][:10], "2026-10-29")
        self.assertEqual(barcelos["title"], "Enfermeiro(a) — Barcelos")

    def test_empresa_a_empresa(self) -> None:
        self.assertIn("Marília Silva", self.by_company)
        self.assertNotIn("Ordem dos Enfermeiros — Ofertas de emprego", self.by_company)


if __name__ == "__main__":
    unittest.main()
