"""Testes offline do leitor Ninacare (dados sintéticos com a forma do JSON Inertia)."""
from __future__ import annotations

import json
import unittest

from sources.ninacare import list_page, page_props, parse_job, summary_lines

JOB = {
    "id": "01aaaaaaaaaaaaaaaaaaaaaaaa",
    "slug_id": "infermiere-milano-01aaaaaaaaaaaaaaaaaaaaaaaa",
    "title": "Infermiere/a – Tempo indeterminato e alloggio | Milano",
    "job_type_pretty": "Infermiere",
    "status": "PUBLISHED",
    "is_active": True,
    "published_at": "2026-09-14T09:03:57.000000Z",
    "description": "<p>Ospedale di Milano ricerca <strong>Infermieri</strong> per reparti di degenza e sala operatoria, "
    "con affiancamento iniziale.</p><p>Scrivi a selezione@example.it</p>",
    "salary_is_hidden": False,
    "salary_amount": 27606.96,
    "salary_amount_min": 0,
    "salary_amount_max": 0,
    "salary_timeframe": "anno",
    "contract": ["lavoro-a-tempo-indeterminato", "collaborazione-in-partita-iva"],
    "contract_duration": "12",
    "shifts": ["tempo-pieno"],
    "turns": "Turni sulle 24 ore",
    "accomodation": "TEMPORANEO",
    "accomodation_period": "12 mesi",
    "benefits": ["company_accommodation", "company_canteen"],
    "supplements": ["night_bonus"],
    "education_details": "L/SNT1",
    "branch": {"headquarter": {"name": "Ospedale Esempio S.r.l."}},
    "address": {"country": "IT", "region": "Lombardia", "city": "Milano", "cap": "20132"},
}


class NinacareTest(unittest.TestCase):
    def test_page_props_and_list(self) -> None:
        payload = {"component": "PublicJob/Jobs", "props": {"jobs": {"data": [JOB], "last_page": 27}}}
        html = f'<script data-page="app" type="application/json">{json.dumps(payload)}</script>'
        self.assertEqual(page_props(html)["jobs"]["last_page"], 27)
        items, last = list_page(html)
        self.assertEqual((len(items), last), (1, 27))

    def test_parse_job(self) -> None:
        job = parse_job(JOB)
        self.assertIsNotNone(job)
        self.assertEqual(job.company, "Ospedale Esempio S.r.l.")
        self.assertEqual(job.location_district, "Lombardia")
        self.assertEqual(job.profession, "Infermieristica")
        self.assertEqual(job.salary, "27.606,96 € lordi/anno")
        self.assertEqual(job.contract_type, "Tempo indeterminato")
        self.assertEqual(job.application_url, "https://ninacare.it/annunci-di-lavoro/" + JOB["slug_id"])
        self.assertEqual(job.source_id, "ninacare-" + JOB["id"])
        self.assertNotIn("@", job.description)  # contatti fuori dal testo
        self.assertTrue(job.description.endswith("Annuncio pubblicato su Ninacare."))

    def test_summary(self) -> None:
        lines = summary_lines(JOB)
        self.assertIn("Contratto: Tempo indeterminato, Partita IVA, Tempo pieno (12 mesi)", lines)
        self.assertIn("Alloggio incluso (12 mesi)", lines)
        self.assertIn("Benefit: mensa aziendale, maggiorazione notturna", lines)

    def test_skips(self) -> None:
        self.assertIsNone(parse_job({**JOB, "is_active": False}))
        self.assertIsNone(parse_job({**JOB, "accomodation": "NON_INCLUSO", "status": "DRAFT"}))
        no_housing = summary_lines({**JOB, "accomodation": "NON_INCLUSO"})
        self.assertFalse(any(line.startswith("Alloggio") for line in no_housing))
        stats: dict = {}
        self.assertIsNone(parse_job({**JOB, "title": "Risk & Compliance Manager", "job_type_pretty": "Risk & Compliance"}, stats))
        self.assertEqual(stats.get("not_clinical"), 1)


if __name__ == "__main__":
    unittest.main()
