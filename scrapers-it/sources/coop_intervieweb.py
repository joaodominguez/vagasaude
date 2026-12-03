"""Cooperative e fondazioni socio-sanitarie con portale Intervieweb pubblico (2026-12-03, fonti nuove della Saúde IT).

Stesso template HTML del lettore generico (``_intervieweb.py``): lista ``.vacancy__render`` con paginazione
``vacancyListCareer`` e dettaglio ``/jobs/<slug>-<id>/it/``. Robots: ``zinrec.intervieweb.it`` e
``coopselios.intervieweb.it`` rispondono 404 al robots.txt (nessun divieto); niente login, niente chiavi API.
Solo ruoli clinici/assistenziali (OSS/ASA, infermieri, fisioterapisti, educatori professionali…): educatori di nido,
pulizie, cucina e amministrativi restano fuori dal filtro di ``classify_row``. Datore di lavoro diretto (non agenzia).

- Fondazione Sacra Famiglia (RSA/RSD e disabilità, Lombardia/Piemonte/Liguria): portale «zinrec» multi-cliente.
- CADIAI Cooperativa Sociale (Bologna/Emilia): portale «zinrec».
- Coopselios Cooperativa Sociale (RSA/RSD in più regioni): dominio proprio.
"""
from ._intervieweb import InterviewebScraper


class SacraFamigliaScraper(InterviewebScraper):
    slug = "sacra-famiglia"
    name = "Fondazione Sacra Famiglia - Lavora con noi"
    company = "Fondazione Sacra Famiglia"
    career_url = "https://zinrec.intervieweb.it/sacrafamiglia/it/career"
    job_prefix = "https://zinrec.intervieweb.it/sacrafamiglia"


class CadiaiScraper(InterviewebScraper):
    slug = "cadiai"
    name = "CADIAI Cooperativa Sociale - Lavora con noi"
    company = "CADIAI Cooperativa Sociale"
    career_url = "https://zinrec.intervieweb.it/cadiai/it/career"
    job_prefix = "https://zinrec.intervieweb.it/cadiai"


class CoopseliosScraper(InterviewebScraper):
    slug = "coopselios"
    name = "Coopselios Cooperativa Sociale - Lavora con noi"
    company = "Coopselios"
    career_url = "https://coopselios.intervieweb.it/app.php?module=career&lang=it"


SCRAPER_CLASSES = (SacraFamigliaScraper, CadiaiScraper, CoopseliosScraper)
