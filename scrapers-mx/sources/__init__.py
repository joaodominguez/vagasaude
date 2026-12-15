"""Registro de scrapers de Empleo Salud México (empleosalud.com.mx, es-MX).

Para añadir una fuente: copiar `_template.py`, leer robots.txt ANTES (anotar resultado y fecha en el docstring),
registrar aquí (clave = `slug`) y reflejarla en apps/web-mx/src/lib/sources.ts. Valores de `sector`:
publico | privado | concertado. Las fuentes `kind = "notices"` van a /api/recruitment/ingest.
DISABLED_SCRAPERS: implementadas pero que hoy no pueden correr (ver docstring de cada una).
"""
from .dof_vacantes import DofVacantesScraper
from .hospital_angeles import HospitalAngelesScraper
from .pandape_mx import NEW_ACCOUNTS, FarmaciasSimilaresScraper, AxaKeraltyScraper, LmPolancoScraper, MedicaSurScraper
from .tecsalud import TecSaludScraper

SCRAPERS: dict = {scraper.slug: scraper for scraper in (
    HospitalAngelesScraper, DofVacantesScraper, TecSaludScraper, LmPolancoScraper, AxaKeraltyScraper, MedicaSurScraper, *NEW_ACCOUNTS,
    FarmaciasSimilaresScraper,  # 15/12/2026: ligada (dry run: 26 vagas clínicas de 1 371 anúncios)
)}
# Fuentes registradas pero NO activas: `all` no las ejecuta; solo con --source <slug> explícito.
DISABLED_SCRAPERS: dict = {}
