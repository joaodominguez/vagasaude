"""Texto legível a partir de um PDF de anúncio (edital/aviso).

Usa pypdf se estiver instalado; sem ele devolve "" (o anúncio fica sem
texto e vai para revisão em vez de ser publicado só com o título).
"""
from __future__ import annotations

import io
import re
from collections import Counter

try:  # pragma: no cover - depende do ambiente
    from pypdf import PdfReader
except Exception:  # pragma: no cover
    PdfReader = None  # type: ignore[assignment]

_BREAK_RE = re.compile(r"^(?:[•▪●◦\-–*]|\d+(?:\.\d+)*\s*[-–.)]|[a-z]\)\s)")


def pdf_to_text(data: bytes, *, max_pages: int = 8, max_chars: int = 8000) -> str:
    if not PdfReader or not data or data[:4] != b"%PDF":
        return ""
    try:
        reader = PdfReader(io.BytesIO(data))
        pages = [(p.extract_text() or "") for p in reader.pages[:max_pages]]
    except Exception:
        return ""
    return clean_pdf_pages(pages, max_chars=max_chars)


def clean_pdf_pages(pages: list[str], *, max_chars: int = 8000) -> str:
    page_lines = [
        [re.sub(r"[ \t ]+", " ", line).strip() for line in page.splitlines()]
        for page in pages
    ]
    # Cabeçalhos/rodapés repetidos em várias páginas (morada, n.º de página).
    counts = Counter(line for lines in page_lines for line in set(lines) if line)
    repeated = {line for line, n in counts.items() if len(page_lines) > 1 and n > 1 and len(line) < 120}

    paragraphs: list[str] = []
    current = ""
    for lines in page_lines:
        for line in lines:
            if line in repeated or re.fullmatch(r"(p[aá]g(ina)?\.?\s*)?\d+(\s*(/|de)\s*\d+)?", line, re.I):
                continue
            if not line:
                if current:
                    paragraphs.append(current)
                    current = ""
                continue
            if current and (_BREAK_RE.match(line) or current.endswith((":", ";"))):
                paragraphs.append(current)
                current = line
            elif current:
                current = current + line if current.endswith("-") and not current.endswith(" -") else f"{current} {line}"
            else:
                current = line
    if current:
        paragraphs.append(current)

    out = "\n\n".join(p for p in paragraphs if p)
    if len(out) > max_chars:
        cut = out.rfind("\n\n", 0, max_chars)
        out = out[: cut if cut > max_chars // 2 else max_chars].rstrip()
    return out
