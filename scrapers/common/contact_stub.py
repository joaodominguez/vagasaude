"""Tira do texto das vagas as frases com o e-mail escondido do Net-Empregos (---@--- / «(ver email no anúncio original)»)
e o que só fazia sentido com ele («…enviar CV para:», «No assunto do email…», «Candidaturas» que fica vazio)."""
import re
STUB = re.compile(r"-{2,}@-{2,}|\(ver e-?mail no anúncio original\)", re.I)
# fim de frase: . ! ? seguido de espaço e maiúscula/emoji/número (não parte «C.V. para», «Sr. Silva»)
SENT = re.compile(r"(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9\U0001F300-\U0001FAFF•\-])")
ASSUNTO = re.compile(r"^\W*(no |em |com )?(o )?assunto\b|\bno assunto\b|^\W*(indicando|referindo|mencionando|colocando)\b", re.I)
HEAD = re.compile(r"^\W*(candidaturas?|como (se )?candidatar[^.]*|contactos?|envio de candidaturas?|interessad[oa]s?\??)\W*$", re.I)

def _clean_line(line):
    if not STUB.search(line):
        return line
    keep = [s for s in SENT.split(line) if not STUB.search(s)]
    rest = " ".join(keep).strip()
    if len(re.sub(r"[\W_]", "", rest)) < 20 or ASSUNTO.search(rest):
        return None
    return rest

def _drop_last_sentence(line):
    """«Texto útil. Interessados deverão enviar CV para:» -> «Texto útil.»; None se não sobrar nada."""
    parts = SENT.split(line.strip())
    rest = " ".join(parts[:-1]).strip()
    return rest if len(re.sub(r"[\W_]", "", rest)) >= 20 else None


def _unbalanced(line):
    """Assunto entre aspas que continua na linha seguinte («… com o assunto 'Candidatura X» / «- Nome'»)."""
    return (line.count("'") % 2 == 1) or (line.count("“") != line.count("”"))


def strip_contact(text: str) -> str:
    if not text or not STUB.search(text):
        return text
    paras = [p.split("\n") for p in re.split(r"\n[ \t]*\n", text)]
    out = []
    drop_next_assunto = False
    for lines in paras:
        if drop_next_assunto and lines and ASSUNTO.search(lines[0]):
            drop_next_assunto = False
            continue  # «No assunto do email deverá constar: …» depois do e-mail removido
        drop_next_assunto = False
        if not any(STUB.search(l) for l in lines):
            out.append(lines); continue
        new = []
        quote_open = False
        for l in lines:
            c = _clean_line(l)
            if c is None:
                # a linha anterior só apresentava o e-mail («… para:») — sai também
                while new and new[-1].rstrip().endswith(":"):
                    new[-1] = _drop_last_sentence(new[-1])
                    if new[-1] is None:
                        new.pop()
                    else:
                        break
                quote_open = _unbalanced(l)
                continue
            if quote_open:
                if _unbalanced(l):
                    quote_open = False
                continue
            if c != l and _unbalanced(l[: len(l) - len(c)] if l.endswith(c) else l.replace(c, "", 1)):
                quote_open = True
            new.append(c)
        new = [l for l in new if not (STUB.search(l) or ASSUNTO.search(l))]
        if not new or all(HEAD.match(l) or not l.strip() for l in new):
            # parágrafo só com o contacto: limpa o «… para:» / «Candidaturas» do parágrafo anterior
            while out and out[-1] and out[-1][-1].rstrip().endswith(":"):
                last = _drop_last_sentence(out[-1][-1])
                if last is None:
                    out[-1].pop()
                    if not out[-1]:
                        out.pop()
                else:
                    out[-1][-1] = last
                    break
            if out and all(HEAD.match(l) or not l.strip() for l in out[-1]):
                out.pop()
            drop_next_assunto = True
            continue
        out.append(new)
    # títulos órfãos no fim
    while out and all(HEAD.match(l) or l.rstrip().endswith(":") or not l.strip() for l in out[-1]):
        out.pop()
    return "\n\n".join("\n".join(p).strip() for p in out if "\n".join(p).strip()).strip()


_ASSUNTO_ANY = re.compile(r"\bassunto\b", re.I)
_LIST = re.compile(r"^\s*([-•*–]|\d+[.)])\s*")


def _second_pass(text: str) -> str:
    """Num texto que tinha o e-mail: sai também o que falava do assunto do e-mail e os títulos que ficaram vazios."""
    paras = [p.split("\n") for p in re.split(r"\n[ \t]*\n", text)]
    out = []
    carry = False  # «Assunto do e-mail:» terminou o parágrafo: o parágrafo seguinte (1 linha) era o assunto
    for lines in paras:
        if carry and len([x for x in lines if x.strip()]) == 1 and len(lines[0]) < 140:
            carry = False
            continue
        carry = False
        new, skip_list, quote_open = [], False, False
        for l in lines:
            if quote_open:
                if _unbalanced(l):
                    quote_open = False
                continue
            if skip_list and _LIST.match(l):
                continue
            skip_list = False
            if _ASSUNTO_ANY.search(l):
                kept = [s for s in SENT.split(l) if not _ASSUNTO_ANY.search(s)]
                removed = l.replace(" ".join(kept), "", 1) if kept else l
                if _unbalanced(removed):
                    quote_open = True
                if removed.rstrip().endswith(":"):
                    skip_list = True
                rest = " ".join(kept).strip()
                if len(re.sub(r"[\W_]", "", rest)) >= 20:
                    new.append(rest)
                continue
            new.append(l)
        if skip_list:
            carry = True
        if any(x.strip() for x in new):
            out.append(new)
    # títulos/«…:» órfãos no fim do texto
    while out:
        last = out[-1]
        while last and (not last[-1].strip() or HEAD.match(last[-1]) or last[-1].rstrip().endswith(":")):
            last.pop()
        if last:
            break
        out.pop()
    return "\n\n".join("\n".join(p).strip() for p in out if "\n".join(p).strip()).strip()


_strip_contact_1 = strip_contact


def strip_contact(text: str) -> str:  # noqa: F811
    if not text or not STUB.search(text):
        return text
    return _second_pass(_strip_contact_1(text))
