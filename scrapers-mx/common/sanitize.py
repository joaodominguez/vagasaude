"""Limpieza de texto común a los scrapers mexicanos: sin datos personales en las descripciones."""
from __future__ import annotations

import re

EMAIL_RE = re.compile(r"[\w.+-]+\s?@\s?[\w-]+(?:\.[\w-]+)+")
# Teléfonos de México (10 dígitos, con o sin +52 / lada) y formatos internacionales con separadores.
PHONE_RE = re.compile(
    r"(?<![\w/])(?:\+?52[\s\-.]?)?(?:\(?\d{2,3}\)?[\s\-.]?)\d{3,4}[\s\-.]?\d{4}(?!\d)"
    r"|(?<![\w/])\+\d{1,3}[\s\-.]?\(?\d{1,4}\)?(?:[\s\-.]?\d{2,4}){2,4}(?!\d)"
)
CONTACT_MARK = "(consulta el anuncio oficial)"


def strip_contacts(text: str | None) -> str:
    """Quita correos y teléfonos (no se publican en las descripciones)."""
    if not text:
        return ""
    text = EMAIL_RE.sub(CONTACT_MARK, text)
    text = PHONE_RE.sub(CONTACT_MARK, text)
    mark = re.escape(CONTACT_MARK)
    text = re.sub(rf"({mark})(?:[\s,;/]*(?:o|y)?[\s,;/]*{mark})+", r"\1", text)
    return text


def clip(text: str, limit: int) -> str:
    text = (text or "").strip()
    if len(text) <= limit:
        return text
    cut = text[:limit].rsplit(" ", 1)[0].rstrip(",;:- ")
    return cut + "..."
