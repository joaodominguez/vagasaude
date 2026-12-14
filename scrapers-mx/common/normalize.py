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
    text = html_unescape(text).replace("\xa0", " ")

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
    if "indefinid" in t or "tiempo indeterminado" in t or re.search(r"\bfijo\b", t) or "plaza en propiedad" in t:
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
    # Personal auxiliar o técnico NO es Medicina aunque el título contenga «anestesia» (si no, se le mostraría el
    # salario de referencia de un médico). Va antes de todo lo demás.
    (re.compile(r"asistente de anestesi|auxiliar de anestesi|tecnic[oa] (en |de )?anestesi|instrumentista|circulante"), "Técnico sanitario"),
    # Médico (también radiólogo, patólogo...) aunque el título lleve términos de técnico; no auxiliares/asistentes.
    (re.compile(r"^(?!.*\b(auxiliar|asistente|tecnic[oa]|enfermer\w*|dental)\b).*\bmedic[oa]s?\b"), "Medicina"),
    (re.compile(r"endodoncist|periodoncist|odontopediatr|maxilofacial|cirujano dentista|\bodontolog|\bdentista"), "Odontología"),
    (re.compile(r"tecnic[oa] (en |de )?rehabilitacion|\bterapeuta (en )?rehabilitacion|\bterapeuta ocupacional"), "Fisioterapia"),
    (re.compile(r"laboratorist|toma de muestra|flebotom|banco de sangre|mastograf|ultrasonid|densitometr|tomograf|resonancia magnetica|imagen de mama|tecnic[oa] (en |de )?imagen"), "Técnico sanitario"),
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
    r"nominas|facturacion|cobranza|recepcion|asesor comercial|gestor de|calidad|abogad|juridic|diseno|"
    r"promotor|ejecutiv|vendedor|cajer|suministro|roperia|lavanderia|servicios alimentarios|atencion a usuarios|"
    r"atencion al colaborador|programador|analista de cuentas|analista financier|practicante|chofer|"
    r"excelencia operacional|programacion diagnostica"
)

# Profesiones clínicas: lo único que publican las fuentes de empleadores mixtos (Pandapé: LM Polanco, AXA Keralty,
# Médica Sur tienen también puestos administrativos y comerciales).
CLINICAL_PROFESSIONS = frozenset({
    "Medicina", "Enfermería", "Técnico sanitario", "Odontología", "Fisioterapia", "Nutrición", "Psicología",
    "Farmacia", "Técnico de farmacia", "TCAE", "Celador", "Óptica y audiología", "Trabajo social",
})


def is_clinical_title(title: str) -> bool:
    """Puesto clínico o de apoyo asistencial directo (camillero incluido), sin los administrativos ni comerciales."""
    if is_non_health_title(title):
        return False
    t = norm(title)
    if re.search(r"\b(gerent\w*|subgerent\w*|director\w*|subdirector\w*)\b|informacion medica y financiera", t):
        return False
    if "camiller" in t:
        return True
    return guess_profession(title) in CLINICAL_PROFESSIONS


# --- Títulos -----------------------------------------------------------------------------------------------
_TITLE_FIXES = {
    "admision": "admisión", "enfermeria": "enfermería", "tecnico": "técnico", "tecnica": "técnica", "medico": "médico",
    "medica": "médica", "quimico": "químico", "quimica": "química", "radiologo": "radiólogo", "nefrologo": "nefrólogo",
    "farmaceutico": "farmacéutico", "hospitalizacion": "hospitalización", "quirofano": "quirófano",
    "analisis": "análisis", "clinico": "clínico", "clinica": "clínica", "hemodialisis": "hemodiálisis",
    "operaciones": "operaciones", "pediatria": "pediatría", "cardiologo": "cardiólogo", "ginecologo": "ginecólogo",
    "neurologo": "neurólogo", "oncologo": "oncólogo", "traumatologo": "traumatólogo", "anestesiologo": "anestesiólogo",
    "gastroenterologo": "gastroenterólogo", "urologo": "urólogo", "dermatologo": "dermatólogo", "psicologo": "psicólogo",
    "nutriologo": "nutriólogo", "fisioterapia": "fisioterapia", "esterilizacion": "esterilización",
    "inhaloterapia": "inhaloterapia", "intensiva": "intensiva", "quirurgicas": "quirúrgicas", "quirurgica": "quirúrgica",
    "cirugia": "cirugía", "ambulatoria": "ambulatoria", "informacion": "información", "gestion": "gestión",
    "atencion": "atención", "recepcion": "recepción", "sucursal": "sucursal", "cuentas": "cuentas",
}
_TITLE_ACRONYMS = {
    "cdmx": "CDMX", "ha": "HA", "qro": "Qro.", "jci": "JCI", "utia": "UTIA", "utim": "UTIM", "ceye": "CEYE",
    "uci": "UCI", "uti": "UTI", "imss": "IMSS", "rh": "RR. HH.", "hametropolitano": "HA Metropolitano", "tc": "TC",
    "ii": "II", "iii": "III",
}
_TITLE_PROPER = {
    "xalapa": "Xalapa", "torreon": "Torreón", "morelia": "Morelia", "culiacan": "Culiacán", "guadalajara": "Guadalajara",
    "queretaro": "Querétaro", "acoxpa": "Acoxpa", "metropolitano": "Metropolitano", "londres": "Londres",
    "puebla": "Puebla", "leon": "León", "monterrey": "Monterrey", "merida": "Mérida", "cancun": "Cancún",
    "tampico": "Tampico", "tijuana": "Tijuana", "mexicali": "Mexicali", "pachuca": "Pachuca", "cuernavaca": "Cuernavaca",
    "chihuahua": "Chihuahua", "saltillo": "Saltillo", "villahermosa": "Villahermosa", "cediasa": "Cediasa",
    "pedregal": "Pedregal", "lindavista": "Lindavista", "interlomas": "Interlomas", "mocel": "Mocel",
}
_TITLE_LOWER_WORDS = {"de", "del", "la", "las", "los", "el", "y", "e", "en", "para", "con", "a", "al", "o", "u", "por", "un", "una"}


def normalize_title(title: str | None) -> str:
    """Título con capitalización normal en español.

    Convierte MAYÚSCULAS y Title Case («Auxiliar De Admision Y Cajas») en «Auxiliar de admisión y cajas»; un
    título que ya viene en minúsculas/frase normal solo se limpia de espacios. No toca nunca el slug (lo fija el
    almacén al crear la vacante)."""
    text = re.sub(r"\s+", " ", html_unescape(title or "")).strip(" -–·")
    if not text:
        return ""
    # Texto duplicado pegado («Auxiliar De Admisión Y CajaAuxiliar De Admisión Y Caja Cdmx»).
    dup = re.match(r"^(.{10,}?)\1", text, re.I)
    if dup:
        first = dup.group(1).strip()
        text = (first + " " + text[2 * len(dup.group(1)):].strip()).strip()
    words = re.findall(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{4,}", text)
    capitalised = sum(1 for w in words if w[0].isupper() and not w.isupper() and w[1:] == w[1:].lower())
    shouting = bool(words) and sum(1 for w in words if w.isupper()) >= max(2, len(words) * 0.6)
    function_cap = any(w in {"De", "Del", "La", "Las", "Los", "En", "Para", "Con", "Y", "Al", "Por"} for w in text.split())
    title_case = capitalised >= 2 and (function_cap or capitalised >= len(words) * 0.8)
    convert = shouting or title_case
    out: list[str] = []
    for i, raw in enumerate(text.split(" ")):
        m = re.match(r"^([^\wÁÉÍÓÚÜÑáéíóúüñ]*)(.*?)([^\wÁÉÍÓÚÜÑáéíóúüñ]*)$", raw)
        pre, core, post = m.group(1), m.group(2), m.group(3)
        key = strip_accents(core).lower()
        if convert and key in _TITLE_ACRONYMS:
            word = _TITLE_ACRONYMS[key]
        elif convert and key in _TITLE_PROPER:
            word = _TITLE_PROPER[key]
        elif key in _TITLE_FIXES:
            fixed = _TITLE_FIXES[key]
            word = fixed if (convert or core.islower()) else fixed[:1].upper() + fixed[1:] if core[:1].isupper() else fixed
        else:
            word = core.lower() if convert else core
        if convert and (i == 0 or (out and out[-1].endswith((":", "-", "–")))):
            word = word[:1].upper() + word[1:]
        out.append(pre + word + post)
    return " ".join(out)


def is_non_health_title(title: str) -> bool:
    """True para puestos no sanitarios (seguridad, mantenimiento, comercial, RR. HH...) que no se publican."""
    return bool(_MX_NOT_HEALTH.search(norm(title)))


def guess_profession(title: str, fallback: str | None = None) -> str:
    t = norm(title or "")
    for pattern, label in _MX_RULES:
        if pattern.search(t):
            return label
    return _guess_profession_base(title, fallback)


def disambiguate_titles(jobs: list) -> list:
    """El almacén del sitio deduplica por empresa + título + ESTADO: dos vacantes iguales en municipios distintos
    del mismo estado se verían como duplicado y solo saldría una. Aquí se les añade el municipio al título
    («Flebotomista – Coyoacán»), salvo que ya lo lleve. El slug no cambia (lo fija el sourceId)."""
    groups: dict[str, list] = {}
    for job in jobs:
        groups.setdefault(f"{norm(job.company)}|{norm(job.title)}|{norm(job.location_district)}", []).append(job)
    for group in groups.values():
        if len(group) < 2:
            continue
        for job in group:
            city = job.location_concelho
            if city and norm(city) not in norm(job.title):
                job.title = f"{job.title} – {city}"
    return jobs
