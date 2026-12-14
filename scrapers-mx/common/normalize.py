"""Normalización para fuentes mexicanas (es-MX), Empleo Salud.

Estados INEGI (common/geo_mx.py) -> campo `location_district`. La clasificación por título parte de la
de España (es-ES); los labels de profesión deben coincidir con apps/web-mx/src/lib/taxonomies.ts.
"""
from __future__ import annotations

import hashlib
import re
import unicodedata
from html import unescape as html_unescape

from .geo_mx import CITY_TO_STATE, DEFAULT_DISTRICT, STATE_ALIASES, STATES

def strip_accents(text: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c)
    )


def norm(text: str) -> str:
    text = strip_accents(text or "")
    text = re.sub(r"[^a-zA-Z0-9\s]", " ", text).lower()
    return re.sub(r"\s+", " ", text).strip()


def dedupe_hash(title: str, company: str, district: str) -> str:
    key = f"{norm(title)}|{norm(company)}|{norm(district)}"
    return hashlib.sha256(key.encode()).hexdigest()


def slugify(text: str) -> str:
    text = norm(text).replace(" ", "-")
    return re.sub(r"-+", "-", text).strip("-")[:80]


def html_to_text(html: str | None) -> str:
    if not html:
        return ""

    text = re.sub(r"(?is)<(script|style|head|title).*?>.*?</\1>", " ", html)
    text = re.sub(r"(?i)<br\s*/?>", "\n", text)
    text = re.sub(r"(?i)</(p|div|h[1-6]|tr)>", "\n", text)
    text = re.sub(r"(?i)</li>", "\n", text)
    text = re.sub(r"(?i)<li[^>]*>", "- ", text)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html_unescape(text)

    def is_list_item(line: str) -> bool:
        return bool(re.match(r"^[-•*]\s+\S", line) or re.match(r"^\d+[.)]\s+\S", line))

    raw_lines: list[str] = []
    for raw_line in text.splitlines():
        line = re.sub(r"[ \t]+", " ", raw_line).strip()
        if not line:
            raw_lines.append("")
            continue
        # Remove residual CSS / boilerplate from ATS HTML wrappers.
        if (
            line.startswith(".")
            or "{" in line
            or "}" in line
            or line.lower().startswith("a document with")
            or line.lower() in {"html", "body"}
        ):
            continue
        raw_lines.append(line)

    lines: list[str] = []
    for i, line in enumerate(raw_lines):
        if not line:
            prev = next((l for l in reversed(lines) if l), "")
            nxt = next((l for l in raw_lines[i + 1 :] if l), "")
            if not prev or not nxt:
                continue
            # Keep list blocks tight; no blank between intro/title and list.
            if is_list_item(prev) and is_list_item(nxt):
                continue
            if not is_list_item(prev) and is_list_item(nxt):
                continue
            if lines and lines[-1] == "":
                continue
            lines.append("")
            continue
        lines.append(line)

    cleaned = "\n".join(lines)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


def guess_district(city: str | None, region: str | None = None) -> str:
    """Devuelve el estado (nombre de geo_mx.STATES) o "México" si no se reconoce."""
    states_norm = {norm(s): s for s in STATES}
    for value in (region, city):
        if not value:
            continue
        cleaned = value.strip("[]\"' ").replace('"', "").replace("[", "").replace("]", "")
        pieces = [p.strip() for p in re.split(r"[,;|/]", cleaned) if p.strip()]
        for piece in reversed(pieces) if len(pieces) > 1 else pieces:
            key = norm(piece)
            if key in ("mexico", "mx", "mex", "mexico mx", "mexico mex"):
                continue
            for table in (states_norm, STATE_ALIASES, CITY_TO_STATE):
                if key in table:
                    return table[key]
        key = norm(cleaned)
        for table in (states_norm, STATE_ALIASES, CITY_TO_STATE):
            for alias in sorted(table, key=len, reverse=True):
                if len(alias) < 4:
                    continue
                if re.search(rf"\b{re.escape(alias)}\b", key):
                    return table[alias]
    return DEFAULT_DISTRICT


RULES: list[tuple[tuple[str, ...], str]] = [
    (
      (
        "formador",
        "formadora",
        "docente",
        "tecnico de formacion",
        "responsable de formacion",
        "coordinador de formacion",
        "coordinadora de formacion",
        "instructor",
        "e-learning",
        "elearning",
        "educacion clinica",
      ),
      "Formación",
    ),
    # Comercial/farma antes de Medicina/Farmacia (visitador médico, DIM…).
    (
      (
        "delegado de informacion medica",
        "delegada de informacion medica",
        "informador tecnico",
        "visitador medico",
        "visitadora medica",
        "medical science liaison",
        "msl",
        "key account",
        "comercial",
        "sales",
        "business development",
        "account manager",
        "product specialist",
        "especialista de producto",
      ),
      "Comercial / Farma",
    ),
    (
      (
        "tecnico de farmacia",
        "tecnico en farmacia",
        "tecnica en farmacia",
        "tecnica de farmacia",
        "auxiliar de farmacia",
        "tecnico medio sanitario farmacia",
        "tecnica media sanitaria farmacia",
        "parafarmacia",
      ),
      "Técnico de farmacia",
    ),
    (("farmaceutic", "farmacia", "pharmacist",), "Farmacia"),
    (
      (
        "odontolog",
        "dentista",
        "estomatolog",
        "ortodoncist",
        "higienista dental",
        "auxiliar dental",
        "protesico dental",
      ),
      "Odontología",
    ),
    # TCAE antes de Enfermería ("auxiliar de enfermería" contiene "enfermer").
    (
      (
        "tcae",
        "auxiliar de enfermeria",
        "tecnico en cuidados auxiliares",
        "tecnica en cuidados auxiliares",
        "tecnico de cuidados auxiliares",
        "cuidados auxiliares de enfermeria",
        "tecnico auxiliar de enfermeria",
        "gerocultor",
        "gerocultora",
        "auxiliar de geriatria",
        "auxiliar sociosanitario",
        "atencion sociosanitaria",
        "cuidador",
        "cuidadora",
        "auxiliar de clinica",
        "auxiliar de ayuda a domicilio",
      ),
      "TCAE",
    ),
    (("celador", "celadora", "camillero", "camillera",), "Celador"),
    (("enfermer", "matron", "nurse", "nursing",), "Enfermería"),
    # Técnicos con título explícito (antes de Medicina: "técnico en radiodiagnóstico").
    (
      (
        "tecnico superior",
        "tecnica superior",
        "tecnico especialista",
        "tecnico de laboratorio",
        "tecnico en laboratorio",
        "tecnico de rayos",
        "tecnico en radio",
        "tecnico en imagen",
        "tecnico de imagen",
        "tecnico en emergencias",
        "tecnico de emergencias",
        "tecnico sanitario",
        "tecnico en anatomia",
        "terapeuta ocupacional",
        "logoped",
        "audioprotes",
        "ortoprotes",
        "podolog",
        "optometr",
        "ortoptist",
      ),
      "Técnico sanitario",
    ),
    (
      (
        "medico",
        "medica ",
        "facultativo",
        "medicina",
        "cirujano",
        "pediatra",
        "anestesi",
        "dermatolog",
        "traumatolog",
        "urolog",
        "oftalmolog",
        "psiquiatr",
        "radiologo",
        "geriatra",
        "internista",
        "ginecolog",
        "obstetr",
        "neurolog",
        "cardiolog",
        "patologo",
        "forense",
        "physician",
        "medico residente",
        "reumatolog",
        "endocrin",
        "dermatolog",
        "traumatolog",
        "otorrino",
        "urolog",
        "oftalmolog",
        "neumolog",
        "nefrolog",
        "hematolog",
        "oncolog",
        "anestesiolog",
        "psiquiatra",
      ),
      "Medicina",
    ),
    (("fisioterap", "physiotherap", "osteopat",), "Fisioterapia"),
    (
      (
        "radiologia",
        "radiodiagnostico",
        "laboratorio",
        "laboratory",
        "diagnostico por imagen",
        "analisis clinicos",
        "anatomia patologica",
        "biolog",
        "bioquim",
        "microbiolog",
        "biomedic",
        "dietetica",
      ),
      "Técnico sanitario",
    ),
    (("psicolog", "psychologist",), "Psicología"),
    (("nutric", "dietista",), "Nutrición"),
    (
      (
        "trabajador social",
        "trabajadora social",
        "trabajo social",
        "integrador social",
        "educador social",
      ),
      "Trabajo social",
    ),
    (
      (
        "coordinador",
        "coordinadora",
        "director",
        "directora",
        "subdirector",
        "gerente",
        "gestor",
        "gestora",
        "jefe de",
        "jefa de",
        "supervisor",
        "supervisora",
        "responsable de",
        "recursos humanos",
        "calidad",
        "compliance",
        "logistica",
        "almacen",
        "compras",
        "mantenimiento",
        "financier",
        "contab",
        "controller",
        "limpieza",
        "cocinero",
        "cocina",
        "seguridad",
      ),
      "Gestión y apoyo",
    ),
    (
      (
        "administrativ",
        "recepcion",
        "secretari",
        "atencion al cliente",
        "atencion al paciente",
        "contact center",
        "call center",
        "telefonista",
        "admision",
        "documentacion clinica",
      ),
      "Administrativo",
    ),
]


_GENDER_SUFFIX_RE = re.compile(r"/(?:a|as|os|o)\b", re.I)


def _guess_profession_base(title: str, fallback: str | None = None) -> str:
    # "Técnico/a Superior", "Trabajador/a social" -> sin la marca de género.
    t = norm(_GENDER_SUFFIX_RE.sub("", title or ""))
    if "veterin" in t:
        return "Veterinaria"
    # Profesiones sanitarias reguladas: óptico-optometrista y técnico en audiología protésica.
    if re.search(r"optometr|optico optometrista|audioprotesi|audiologia protesica", t):
        return "Óptica y audiología"
    # Solo títulos que empiezan por "Formación ..." (no texto de descripción).
    if len(t) < 70 and t.startswith("formacion "):
        return "Formación"
    for needles, label in RULES:
        if any(norm(n) in t for n in needles):
            return label
    if any(n in t for n in OTHER_HINTS):
        return "Otros"
    if fallback:
        return guess_profession(fallback) if fallback != title else "Otros"
    return "Otros"


OTHER_HINTS = (
    "conductor", "chofer", "helpdesk", "informatica", "sistemas", "data analytics",
    "ingenier", "postdoc", "investigador", "researcher", "desarrollador",
)


def guess_contract(text: str | None) -> str | None:
    """Etiqueta de contrato en español (la app la agrupa en filtros: contracts.ts)."""
    if not text:
        return None
    t = norm(text)
    if "media jornada" in t or "jornada parcial" in t or "tiempo parcial" in t or "part time" in t or "parttime" in t:
        return "Media jornada"
    if "turno" in t or "guardia" in t:
        return "Turnos"
    if "autonomo" in t or "prestacion de servicios" in t or "freelance" in t:
        return "Autónomo"
    if "indefinid" in t or re.search(r"\bfijo\b", t) or "plaza en propiedad" in t:
        return "Indefinido"
    if any(k in t for k in ("temporal", "interin", "eventual", "sustitu", "obra y servicio", "duracion determinada")):
        return "Temporal"
    if "jornada completa" in t or "tiempo completo" in t or "full time" in t or "fulltime" in t:
        return "Jornada completa"
    if "contrato" in t:
        return "Contrato"
    return None


# Ajustes para México (la base es la clasificación de España): términos locales -> labels existentes.
_MX_RULES: list[tuple[re.Pattern, str]] = [
    (re.compile(r"\b(auxiliar|tecnic[oa]|general|especialista|licenciad[oa]|jefe|jefa|supervisor[a]?|coordinador[a]?) (de |en )?enfermer"), "Enfermería"),
    (re.compile(r"\benfermer|\bpasante de enfermer"), "Enfermería"),
    (re.compile(r"paramedic|\btum\b|urgencias medicas|radiolog[oa]\b|\bradiologia|imagenolog|laboratorio|quimic[oa]|\bqfb\b|biomedic|citotecn|histotecn|inhaloterap|terapia respiratoria|anestesi[oa]logo tecnic"), "Técnico sanitario"),
    (re.compile(r"terapeuta fisic|rehabilitacion fisica|terapia fisica"), "Fisioterapia"),
    (re.compile(r"nutriolog|nutricion|dietolog"), "Nutrición"),
    (re.compile(r"camillero|ayudante de enfermer|asistente medic"), "Gestión y apoyo"),
]
_MX_NOT_HEALTH = re.compile(
    r"segurid|vigilan|guardia de seguridad|mantenimiento|intendenc|limpieza|chofer|conductor|jardiner|cociner|lavander|"
    r"almacen|compras|sistemas|desarrollador|marketing|mercadotecnia|ventas|contador|contabil|recursos humanos|"
    r"nominas|facturacion|cobranza|recepcion|asesor comercial|gestor de|calidad|abogad|juridic|diseno"
)


def is_non_health_title(title: str) -> bool:
    """True para puestos no sanitarios (seguridad, mantenimiento, comercial, RR. HH...) que no se publican."""
    return bool(_MX_NOT_HEALTH.search(norm(title)))


def guess_profession(title: str, fallback: str | None = None) -> str:
    t = norm(title or "")
    for pattern, label in _MX_RULES:
        if pattern.search(t):
            return label
    return _guess_profession_base(title, fallback)
