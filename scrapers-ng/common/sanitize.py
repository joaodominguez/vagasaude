"""Text sanitising shared by the Nigerian scrapers: no personal data in job descriptions."""
from __future__ import annotations

import re

EMAIL_RE = re.compile(r"[\w.+-]+\s?@\s?[\w-]+(?:\.[\w-]+)+")
# Nigerian and international phone numbers: +234 8xx..., 080..., 09..., (0)1 ..., 7+ digits with separators.
PHONE_RE = re.compile(r"(?<![\w/])(?:\+?234[\s\-.]?|0)(?:\(0\))?[789][01]\d[\s\-.]?\d{3}[\s\-.]?\d{4}(?!\d)|(?<![\w/])\+\d{1,3}[\s\-.]?\(?\d{1,4}\)?(?:[\s\-.]?\d{2,4}){2,4}(?!\d)")
CONTACT_MARK = "(see the official advert)"


def strip_contacts(text: str | None) -> str:
    """Remove e-mail addresses and phone numbers (kept out of public descriptions)."""
    if not text:
        return ""
    text = EMAIL_RE.sub(CONTACT_MARK, text)
    text = PHONE_RE.sub(CONTACT_MARK, text)
    mark = re.escape(CONTACT_MARK)
    text = re.sub(rf"({mark})(?:[\s,;/]*(?:or|and)?[\s,;/]*{mark})+", r"\1", text)
    return text


def clip(text: str, limit: int) -> str:
    text = (text or "").strip()
    if len(text) <= limit:
        return text
    cut = text[:limit].rsplit(" ", 1)[0].rstrip(",;:- ")
    return cut + "..."
