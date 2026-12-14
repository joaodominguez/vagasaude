"""Registro degli scraper di Offerte Sanita' (Italia).

Per aggiungere una fonte:
  1. copiare sources/_template.py e implementare `fetch()`;
  2. importarla qui e registrarla in SCRAPERS (chiave = `slug`);
  3. aggiungere la voce corrispondente in apps/web-it/src/lib/sources.ts.

Fonti pubbliche (ordine di priorita' contro i duplicati: Veneto > inPA > Gazzetta Ufficiale;
vedi sources/_it_pub.py: i lettori a priorita' piu' bassa rileggono le chiavi di quelli piu' ricchi).
"""
from .affidea import AffideaScraper
from .aou_modena import AouModenaScraper
from .ares_sardegna import AresSardegnaScraper
from .arcs_fvg import ArcsFvgScraper
from .aorn_colli import AornColliScraper
from .asl_napoli3sud import AslNapoli3SudScraper
from .asl_roma1 import AslRoma1Scraper
from .asl_roma2 import AslRoma2Scraper
from .asl_roma3 import AslRoma3Scraper
from .asl_roma5 import AslRoma5Scraper
from .asl_latina import AslLatinaScraper
from .estar_toscana import EstarToscanaScraper
from .anicura import AnicuraScraper
from .auxologico import AuxologicoScraper
from .bianalisi import BianalisiScraper
from .casa_sollievo import CasaSollievoScraper
from .apoteca_natura import ApotecaNaturaScraper
from .cazampa import CazampaScraper
from .cerba import CerbaScraper
from .clariane import ClarianeScraper
from .fatebenefratelli import FatebenefratelliScraper
from .fresenius import FreseniusScraper
from .gemelli import GemelliScraper
from .habilita import HabilitaScraper
from .gu_s4 import GuS4Scraper
from .gvm import GvmScraper
from .humanitas import HumanitasScraper
from .ieo import IeoScraper
from .israelitico import IsraeliticoScraper
from .inpa import InpaScraper
from .kos_group import KosGroupScraper
from .mater_olbia import MaterOlbiaScraper
from .maugeri import MaugeriScraper
from .veneto_concorsi import VenetoConcorsiScraper
from .plone_er import SCRAPER_CLASSES as PLONE_ER_SCRAPERS
from .randstad import RandstadScraper
from .sereni_orizzonti import SereniOrizzontiScraper
from .sospiro import SospiroScraper
from .synlab import SynlabScraper
from .coop_intervieweb import SCRAPER_CLASSES as COOP_INTERVIEWEB_SCRAPERS
from .trasparenza_at import SCRAPER_CLASSES as TRASPARENZA_AT_SCRAPERS
from .ninacare import NinacareScraper

SCRAPERS: dict = {
    scraper.slug: scraper
    for scraper in (VenetoConcorsiScraper, InpaScraper, GuS4Scraper, HumanitasScraper, ClarianeScraper, AnicuraScraper, CerbaScraper, FreseniusScraper,
                    AffideaScraper, MaugeriScraper, AuxologicoScraper, FatebenefratelliScraper, BianalisiScraper, IeoScraper, HabilitaScraper, *PLONE_ER_SCRAPERS, RandstadScraper,
                    # Fontes regionais novas (2026-11-20): ver _it_regional.py / regional.py.
                    AresSardegnaScraper, EstarToscanaScraper, ArcsFvgScraper,
                    # Lote 1 da fase 2 (2026-11-20): Lazio e Campania, leitores a medida (ver regional.py).
                    AslRoma1Scraper, AslRoma2Scraper, AslRoma3Scraper, AslRoma5Scraper, AslNapoli3SudScraper, AornColliScraper,
                    # Fonte nova 2026-12-03: ASL Latina (Joomla, lista HTML por ano).
                    AslLatinaScraper,
                    # Intervieweb: autorizzati dai gruppi il 2026-11-17 (vedi _intervieweb.py).
                    GemelliScraper, GvmScraper, SynlabScraper,
                    # Gruppo KOS (RSA/riabilitazione): lista HTML publica, sem descrizione (2026-11-20).
                    KosGroupScraper,
                    # Lote 2 de fontes privadas (2026-11-25): paginas "lavora con noi" em HTML (robots OK, UA honesto, >= 2 s).
                    MaterOlbiaScraper, CasaSollievoScraper, IsraeliticoScraper, CazampaScraper, SospiroScraper, SereniOrizzontiScraper,
                    # Apoteca Natura (2026-11-25): farmacias; unica fonte esentata dal filtro talent-pool.
                    ApotecaNaturaScraper,
                    # Fonti nuove 2026-12-03: cooperative/fondazioni su Intervieweb pubblico (sources/coop_intervieweb.py).
                    *COOP_INTERVIEWEB_SCRAPERS,
                    # Fonti nuove 2026-12-04: Amministrazione Trasparente › Bandi di concorso (FVG + Sicilia), solo fatti + citazione (trasparenza_at.py).
                    *TRASPARENZA_AT_SCRAPERS,
                    # Ninacare (2026-12-07): feed XML ufficiale dato da Ninacare per Offerte Sanità (sources/ninacare.py).
                    NinacareScraper,
                    # AOU Modena (2026-12-14): FlexCMP + PDF dei bandi (sources/aou_modena.py); da accendere nel timer dopo il 16/12.
                    AouModenaScraper,)
}

# Fonti private (settore "privato", tipo "offerta"): vedi sources/_it_priv.py.
