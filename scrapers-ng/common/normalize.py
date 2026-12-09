"""Normalisation for Nigerian sources (en-NG).

Results must match the app taxonomies:
  - state       -> apps/web-ng/src/lib/nigeria-geo.generated.ts   (field `location_district`)
  - profession  -> apps/web-ng/src/lib/taxonomies.ts              (`professions`)
`guess_profession` returns the LABEL; the URL slug comes from PROFESSION_SLUGS.
The classification by title is mirrored in apps/web-ng/src/lib/job-store.ts (guessProfession),
which is generated from this file by apps/web-ng/scripts/gen-ng-geo.py: after editing the
tables or RULES here, run that script and commit the regenerated TypeScript.
"""
from __future__ import annotations

import hashlib
import re
import unicodedata
from html import unescape as html_unescape

# 36 states + FCT, official names (as in nigeria-geo.generated.ts).
STATES = [
    "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River",
    "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "Federal Capital Territory", "Gombe", "Imo", "Jigawa",
    "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo",
    "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara",
]
DEFAULT_DISTRICT = "Nigeria"

# Geopolitical zones (grouping only).
ZONES = {
    "North Central": ["Benue", "Federal Capital Territory", "Kogi", "Kwara", "Nasarawa", "Niger", "Plateau"],
    "North East": ["Adamawa", "Bauchi", "Borno", "Gombe", "Taraba", "Yobe"],
    "North West": ["Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Sokoto", "Zamfara"],
    "South East": ["Abia", "Anambra", "Ebonyi", "Enugu", "Imo"],
    "South South": ["Akwa Ibom", "Bayelsa", "Cross River", "Delta", "Edo", "Rivers"],
    "South West": ["Ekiti", "Lagos", "Ogun", "Ondo", "Osun", "Oyo"],
}

# Variants / abbreviations of state names.
STATE_ALIASES_RAW = {
    "Federal Capital Territory": ["FCT", "FCT Abuja", "Abuja FCT", "Federal Capital Territory Abuja", "Abuja Municipal"],
    "Akwa Ibom": ["Akwa-Ibom"],
    "Cross River": ["Cross-River"],
    "Nasarawa": ["Nassarawa"],
    "Rivers": ["River State"],
}

# state -> main cities / towns / areas.
_CITIES: dict[str, list[str]] = {
    "Federal Capital Territory": ["Abuja", "Garki", "Wuse", "Wuse 2", "Maitama", "Asokoro", "Gwarinpa", "Jabi", "Utako", "Kubwa",
                                  "Gwagwalada", "Kuje", "Bwari", "Lugbe", "Karu", "Life Camp", "Central Business District"],
    "Lagos": ["Lagos", "Ikeja", "Lekki", "Victoria Island", "Ikoyi", "Yaba", "Surulere", "Apapa", "Ikorodu", "Badagry", "Epe",
              "Ajah", "Maryland", "Oshodi", "Mushin", "Festac", "Amuwo Odofin", "Isolo", "Igbobi", "Idi-Araba", "Gbagada"],
    "Rivers": ["Port Harcourt", "Port-Harcourt", "Obio-Akpor", "Bonny", "Okrika", "Ahoada"],
    "Oyo": ["Ibadan", "Ogbomosho", "Oyo", "Saki", "Iseyin", "Eruwa"],
    "Kano": ["Kano", "Wudil", "Gwale"],
    "Kaduna": ["Kaduna", "Zaria", "Kafanchan", "Kagoro"],
    "Enugu": ["Enugu", "Nsukka", "Agbani", "Udi"],
    "Edo": ["Benin City", "Benin", "Auchi", "Ekpoma", "Irrua", "Uromi"],
    "Plateau": ["Jos", "Bukuru", "Pankshin", "Shendam"],
    "Kwara": ["Ilorin", "Offa", "Omu-Aran"],
    "Ogun": ["Abeokuta", "Ijebu-Ode", "Ijebu Ode", "Sagamu", "Ota", "Ifo", "Ilaro", "Ikenne", "Shagamu"],
    "Imo": ["Owerri", "Orlu", "Okigwe"],
    "Akwa Ibom": ["Uyo", "Eket", "Ikot Ekpene", "Oron"],
    "Cross River": ["Calabar", "Ogoja", "Ikom", "Obudu"],
    "Sokoto": ["Sokoto"],
    "Borno": ["Maiduguri", "Monguno", "Ngala", "Bama", "Dikwa", "Gwoza", "Damboa", "Konduga", "Biu"],
    "Adamawa": ["Yola", "Mubi", "Jimeta", "Numan", "Ganye"],
    "Anambra": ["Onitsha", "Awka", "Nnewi", "Nkpor", "Ekwulobia", "Amaku"],
    "Delta": ["Asaba", "Warri", "Sapele", "Ughelli", "Abraka", "Oghara", "Effurun", "Agbor"],
    "Ondo": ["Akure", "Ondo", "Owo", "Ikare", "Okitipupa", "Ore"],
    "Osun": ["Osogbo", "Ile-Ife", "Ile Ife", "Ife", "Ilesa", "Ede", "Ikirun", "Iwo"],
    "Ekiti": ["Ado-Ekiti", "Ado Ekiti", "Ikere-Ekiti", "Ikere Ekiti", "Ido-Ekiti", "Oye-Ekiti"],
    "Kogi": ["Lokoja", "Anyigba", "Okene", "Idah"],
    "Niger": ["Minna", "Kontagora", "Bida", "Suleja", "Mokwa", "Lapai"],
    "Benue": ["Makurdi", "Gboko", "Otukpo", "Katsina-Ala"],
    "Nasarawa": ["Lafia", "Keffi", "Karu Nasarawa", "Nasarawa Eggon", "Akwanga"],
    "Bauchi": ["Bauchi", "Azare", "Misau"],
    "Gombe": ["Gombe", "Kaltungo"],
    "Taraba": ["Jalingo", "Wukari", "Takum"],
    "Yobe": ["Damaturu", "Potiskum", "Gashua", "Nguru", "Geidam"],
    "Jigawa": ["Dutse", "Hadejia", "Gumel", "Kazaure"],
    "Katsina": ["Katsina", "Daura", "Funtua"],
    "Kebbi": ["Birnin Kebbi", "Argungu", "Zuru"],
    "Zamfara": ["Gusau", "Kaura Namoda", "Talata Mafara"],
    "Bayelsa": ["Yenagoa", "Ogbia", "Amassoma"],
    "Abia": ["Umuahia", "Aba", "Uturu", "Arochukwu"],
    "Ebonyi": ["Abakaliki", "Afikpo", "Ezza"],
}

# Foreign / ambiguous names that must not be mapped.
AMBIGUOUS_KEYS = {"oyo state city", "benin republic", "benin republic cotonou", "niger republic", "ife"}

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
    # &nbsp; and zero-width characters (common in ATS output)
    text = text.replace("\xa0", " ").replace("\u200b", "").replace("\ufeff", "")
    # Puntini elenco alternativi -> "- "
    text = re.sub(r"(?m)^[ \t]*[▪●■◦·–—][ \t]+", "- ", text)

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


def _build_tables() -> tuple[dict, dict]:
    states: dict[str, str] = {}
    for state in STATES:
        states[norm(state)] = state
        states["state " + norm(state)] = state
        states[norm(state) + " state"] = state
    for state, aliases in STATE_ALIASES_RAW.items():
        for alias in aliases:
            states[norm(alias)] = state
    states["abuja"] = "Federal Capital Territory"
    cities: dict[str, str] = {}
    for state, names in _CITIES.items():
        for city in names:
            cities[norm(city)] = state
    # Bare "Benin"/"Niger"/"Ife"/"Ondo"/"Oyo"/"Katsina"/"Kano"... are also state/city names: city table wins for cities.
    cities["benin"] = "Edo"
    return states, cities


STATE_ALIASES, CITY_TO_STATE = _build_tables()

# Profession labels (app taxonomy) -> URL slug.
PROFESSION_SLUGS = {
    "Doctors": "doctors",
    "Nursing & Midwifery": "nursing-midwifery",
    "Pharmacy": "pharmacy",
    "Medical Laboratory": "medical-laboratory",
    "Radiography & Imaging": "radiography-imaging",
    "Physiotherapy & Rehabilitation": "physiotherapy-rehab",
    "Community Health": "community-health",
    "Public Health & Programmes": "public-health-programmes",
    "Dentistry": "dentistry",
    "Optometry": "optometry",
    "Nutrition": "nutrition",
    "Mental Health & Psychology": "mental-health-psychology",
    "Health Administration & Management": "health-admin-management",
    "Other": "other",
}
PROFESSIONS = list(PROFESSION_SLUGS)
OTHER_PROFESSION = "Other"

SECTORS = ("public", "private", "ngo")  # internal values (UI: Public | Private | NGO & International)


def guess_district(city: str | None, region: str | None = None) -> str:
    """Return the state (official name from STATES) or "Nigeria" when not recognised."""
    for value in (region, city):
        if not value:
            continue
        cleaned = re.sub(r"\([^)]*\)", " ", value).strip("[]\"' ").replace('"', "")
        pieces = [p.strip() for p in re.split(r"[,;|/]", cleaned) if p.strip()]
        for piece in reversed(pieces) if len(pieces) > 1 else pieces:
            key = norm(piece)
            if key in ("nigeria", "ng", "nga", "nigeria all"):
                continue
            if key in STATE_ALIASES:
                return STATE_ALIASES[key]
            if key in CITY_TO_STATE:
                return CITY_TO_STATE[key]
        key = norm(cleaned)
        for table in (STATE_ALIASES, CITY_TO_STATE):
            # longer aliases first ("port harcourt" before "harcourt")
            for alias in sorted(table, key=len, reverse=True):
                if alias in AMBIGUOUS_KEYS or len(alias) < 4:
                    continue
                if re.search(rf"\b{re.escape(alias)}\b", key):
                    return table[alias]
    return DEFAULT_DISTRICT


# Classification by title (order = priority). Needles are regexes applied to the normalised title
# (lowercase, no accents, no punctuation).
def _r(*patterns: str) -> re.Pattern:
    return re.compile("|".join(patterns))


RULES: list[tuple[re.Pattern, str]] = [
    # Commercial / IT / technical roles that are not health professions -> Other (before everything else).
    (_r(r"\bsales\b", r"business development", r"account manager", r"key account", r"\bmarketing\b", r"software", r"\bdeveloper\b",
        r"\bict\b", r"\bit (officer|support|manager)\b", r"data analyst", r"\bdriver\b", r"\bsecurity (officer|guard)\b",
        r"electrician", r"plumber", r"\bgardener\b", r"\bcleaner\b", r"\bchef\b", r"\bcook\b", r"engineer", r"graphic design",
        r"web design", r"social media", r"content creator", r"customer care", r"call cent",
        # added by the scrapers (08/12/2026)
        r"anaesth\w* (technician|technologist)", r"anesth\w* (technician|technologist)", r"digital market", r"media manager", r"\bcashier\b"), "Other"),
    (_r(r"\bdent(al|ist|istry)\b", r"orthodont", r"oral (health|surgeon)", r"maxillofacial", r"periodont", r"dentist"), "Dentistry"),
    (_r(r"optometr", r"\boptician", r"ophthalmic (nurse|technician|assistant)"), "Optometry"),
    (_r(r"pharmacist", r"pharmacy", r"pharmaceutical", r"pharmacovigilance", r"pharm tech"), "Pharmacy"),
    # Community health before nursing ("community health officer"), but "community midwife" stays in nursing.
    (_r(r"\bchews?\b", r"\bjchews?\b", r"\bchos?\b", r"community health (officer|extension|worker|practitioner|assistant)",
        r"community health$", r"community health (volunteer|promoter)", r"\bcommunity health\b(?! nurse)", r"community oriented"), "Community Health"),
    (_r(r"\bnurse", r"\bnurses\b", r"nursing", r"midwif", r"\brn\b", r"\brm\b", r"\brphn\b", r"\bmatron\b", r"nurse anaesthet", r"nurse anesthet",
        r"health visitor", r"\bhealth attendant"), "Nursing & Midwifery"),
    (_r(r"physiotherap", r"physical therap", r"occupational therap", r"speech (and language )?therap", r"audiolog", r"prosthe", r"orthotic",
        r"rehabilitation", r"rehab\b"), "Physiotherapy & Rehabilitation"),
    (_r(r"radiograph", r"sonograph", r"mammograph", r"\bmri\b", r"\bct scan", r"imaging (technolog|technician|scientist|specialist)",
        r"radiology (technolog|technician)", r"x ray (tech|operator)"), "Radiography & Imaging"),
    (_r(r"medical laborator", r"laboratory (scientist|technolog|technician|assistant|officer|manager)", r"\bmls\b", r"\bmlt\b",
        r"lab (scientist|technician|technologist|assistant)", r"phlebotom", r"histopatholog(y|ist) (technician|scientist)", r"blood bank",
        r"microbiolog(y|ist)", r"biomedical scientist", r"\bhaematolog(y|ist) (scientist|technician)"), "Medical Laboratory"),
    (_r(r"nutrition", r"dietit", r"dietic"), "Nutrition"),
    (_r(r"psycholog", r"mental health", r"\bmhpss\b", r"psychosocial", r"counsell?or", r"counsell?ing", r"psychotherap",
        r"clinical psycholog", r"behavio(u)?ral health", r"social worker"), "Mental Health & Psychology"),
    # Doctors: after nursing/dentistry/pharmacy ("Nursing officer" must not match "officer").
    (_r(r"\bdoctors?\b", r"\bphysician", r"medical officer", r"medical doctor", r"house officer", r"house ?man", r"house surgeon",
        r"\bregistrar\b", r"senior resident", r"junior resident", r"\bresident (doctor|medical|physician)", r"\bresidency\b",
        r"medical consultant", r"\bmedical director\b", r"chief medical", r"clinical director", r"\bmbbs\b", r"\bmd\b",
        r"surgeon", r"surgery", r"paediatric", r"pediatric", r"anaesthe", r"anesthe", r"gynaecolog", r"gynecolog", r"obstetric",
        r"radiologist", r"patholog", r"cardiolog", r"neurolog", r"ophthalmolog", r"\bent\b", r"otorhino", r"psychiatr", r"dermatolog",
        r"urolog", r"nephrolog", r"oncolog", r"haematolog", r"hematolog", r"endocrin", r"rheumatolog", r"gastroenterolog",
        r"neonatolog", r"intensivist", r"emergency (medicine|physician)", r"family (medicine|physician)", r"general practitioner", r"\bgp\b",
        r"consultant (physician|surgeon|specialist|paediatrician|anaesthetist|radiologist|pathologist|psychiatrist)",
        r"\bconsultant\b.{0,40}(medicine|surgery|paediatric|anaesthe|radiolog|patholog|obstetric|gynaecolog|ophthalm|psychiat|cardiolog|neurolog|urolog|orthop|dermat|oncolog|ent)",
        r"orthopaedic", r"orthopedic", r"public health physician", r"medical specialist", r"clinician", r"medical (lead|advisor|adviser)",
        r"clinical (lead|officer|advisor|adviser)"), "Doctors"),
    # Added by the scrapers (08/12/2026): corporate roles that contain "project manager"/"manager".
    (_r(r"corporate relations", r"company secretary", r"corporate governance"), "Health Administration & Management"),
    (_r(r"epidemiolog", r"public health", r"maternal", r"newborn", r"\bmnh\b", r"\bmnch\b", r"\bm ?& ?e\b", r"\bmeal\b", r"\bmel\b", r"monitoring (and|&) evaluation", r"\bmonitoring\b.{0,20}\blearning\b",
        r"programme (officer|manager|assistant|coordinator|director|lead|specialist|analyst|associate)",
        r"program (officer|manager|assistant|coordinator|director|lead|specialist|analyst|associate)",
        r"project (officer|manager|assistant|coordinator|director|lead|specialist|associate)",
        r"\bsrh\b", r"sexual and reproductive", r"reproductive health", r"health (officer|promotion|education|systems|advisor|adviser|referral|coordinator|specialist|programme|program)",
        r"\bhiv\b", r"\bmalaria\b", r"tuberculosis", r"\btb\b", r"immunis", r"immuniz", r"surveillance", r"strategic information", r"data (manager|officer|clerk)",
        r"\bhis\b", r"health information", r"research (officer|associate|assistant|manager)", r"technical (advisor|adviser|lead|officer)",
        r"\bsbc\b", r"social and behavio", r"safeguarding", r"protection (officer|manager|coordinator)", r"case manager", r"case worker",
        r"\bwash\b", r"community mobili", r"health care worker", r"healthcare worker"), "Public Health & Programmes"),
    (_r(r"administrat", r"\badmin\b", r"manager", r"director", r"coordinator", r"supervisor", r"\bhead\b", r"\bchief\b", r"\bhr\b", r"human resource",
        r"finance", r"account", r"auditor", r"audit", r"procurement", r"logistic", r"supply chain", r"store ?keeper", r"\bstores\b", r"records",
        r"receptionist", r"secretar", r"operations", r"\bofficer\b", r"assistant", r"\bclerk", r"\bhmo\b", r"billing", r"quality", r"compliance",
        r"facilit(y|ies)", r"fleet", r"legal", r"communications", r"\bpr\b", r"\bfundrais", r"\bgrants?\b", r"\blead\b", r"\bspecialist\b", r"compensation", r"\banalyst\b"), "Health Administration & Management"),
]

OTHER_HINTS = ("helpdesk", "technician", "mechanic", "artisan", "welder", "carpenter", "painter", "tailor", "laundry")


def profession_slug(label: str) -> str:
    return PROFESSION_SLUGS.get(label, "other")


def guess_profession(title: str, fallback: str | None = None) -> str:
    t = norm(title or "")
    for pattern, label in RULES:
        if pattern.search(t):
            return label
    if any(n in t for n in OTHER_HINTS):
        return OTHER_PROFESSION
    if fallback and fallback != title:
        return guess_profession(fallback)
    return OTHER_PROFESSION


def guess_contract(text: str | None) -> str | None:
    """Contract label in English (the app groups it in the filters: src/lib/contracts.ts)."""
    if not text:
        return None
    t = norm(text)
    if re.search(r"part time|parttime|\bpt\b", t):
        return "Part-time"
    if re.search(r"locum|\bshift\b|\bshifts\b|on call", t):
        return "Locum / shifts"
    if re.search(r"internship|\bintern\b|\bnysc\b|corps member|trainee|apprentice", t):
        return "Internship"
    if re.search(r"volunteer", t):
        return "Volunteer"
    if re.search(r"permanent|\bpensionable\b|indefinite", t):
        return "Permanent"
    if re.search(r"fixed term|fixed-term|temporary|\bcontract\b|consultancy|consultant contract|short term|project based|limited duration", t):
        return "Fixed-term"
    if re.search(r"full time|fulltime|full-time", t):
        return "Full-time"
    return None
