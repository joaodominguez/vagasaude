"""Testes offline do leitor Ninacare (feed XML oficial, dados sintéticos com a forma do feed)."""
from __future__ import annotations

import unittest

from sources.ninacare import clean_title, parse_feed, parse_job, salary_text

FEED = """<?xml version="1.0" encoding="utf-8"?>
<source>
  <job>
    <title><![CDATA[Infermiere/a - Milano (Milano)]]></title>
    <date><![CDATA[2026-12-03 18:03:47]]></date>
    <referencenumber><![CDATA[01aaaaaaaaaaaaaaaaaaaaaaaa]]></referencenumber>
    <requisitionid><![CDATA[01aaaaaaaaaaaaaaaaaaaaaaaa]]></requisitionid>
    <url><![CDATA[https://ninacare.it/annunci-di-lavoro/infermiere-milano-01aaaaaaaaaaaaaaaaaaaaaaaa?utm_source=offerte_sanita]]></url>
    <company><![CDATA[Ospedale Esempio S.r.l.]]></company>
    <city><![CDATA[Milano]]></city>
    <state><![CDATA[MI]]></state>
    <country><![CDATA[IT]]></country>
    <description><![CDATA[<p>Ospedale di Milano ricerca <strong>Infermieri</strong> per reparti di degenza e sala operatoria, con affiancamento iniziale e contratto a tempo indeterminato.</p>]]></description>
    <education><![CDATA[LAUREA]]></education>
    <jobtype><![CDATA[Tempo pieno]]></jobtype>
    <category><![CDATA[Infermiere]]></category>
    <salary><![CDATA[€1.800,00 / mese]]></salary>
  </job>
  <job>
    <title><![CDATA[Nurse - Boston (MA)]]></title>
    <referencenumber><![CDATA[01bbbbbbbbbbbbbbbbbbbbbbbb]]></referencenumber>
    <url><![CDATA[https://ninacare.it/annunci-di-lavoro/nurse-01bbbbbbbbbbbbbbbbbbbbbbbb]]></url>
    <city><![CDATA[Boston]]></city>
    <country><![CDATA[US]]></country>
    <description><![CDATA[<p>Infermiere per struttura negli Stati Uniti, con contratto e alloggio inclusi per il primo anno di lavoro.</p>]]></description>
    <category><![CDATA[Infermiere]]></category>
  </job>
</source>"""


class NinacareFeedTest(unittest.TestCase):
    def test_parse_feed(self) -> None:
        items = parse_feed(FEED)
        self.assertEqual(len(items), 2)
        self.assertEqual(items[0]["category"], "Infermiere")

    def test_title_and_salary(self) -> None:
        self.assertEqual(clean_title("Tecnico della Riabilitazione Psichiatrica - Udine (Udine)"),
                         "Tecnico della Riabilitazione Psichiatrica")
        self.assertEqual(salary_text("€1.800,00 / mese"), "1.800,00 € / mese")
        self.assertEqual(salary_text("€1.500,00 - €1.900,00 / mese"), "1.500,00 – 1.900,00 € / mese")
        self.assertIsNone(salary_text(""))

    def test_parse_job(self) -> None:
        stats: dict = {}
        it, us = (parse_job(item, stats) for item in parse_feed(FEED))
        self.assertIsNotNone(it)
        self.assertEqual(it.title, "Infermiere/a")
        self.assertEqual(it.company, "Ospedale Esempio S.r.l.")
        self.assertEqual(it.location_district, "Lombardia")
        self.assertEqual(it.source_id, "ninacare-01aaaaaaaaaaaaaaaaaaaaaaaa")
        self.assertIn("utm_source=offerte_sanita", it.application_url)
        self.assertTrue(it.description.startswith("Orario: Tempo pieno\nRetribuzione: 1.800,00 € / mese"))
        self.assertNotIn("Ninacare", it.description)
        self.assertIsNone(us)
        self.assertEqual(stats.get("not_italy"), 1)


if __name__ == "__main__":
    unittest.main()
