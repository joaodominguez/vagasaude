import pytest

from common.normalize import (
    CITY_TO_STATE,
    PROFESSION_SLUGS,
    STATES,
    guess_contract,
    guess_district,
    guess_profession,
    html_to_text,
    profession_slug,
)


def test_36_states_plus_fct():
    assert len(STATES) == 37
    assert "Federal Capital Territory" in STATES and "Lagos" in STATES


@pytest.mark.parametrize("city,state", [
    ("Abuja", "Federal Capital Territory"), ("Garki", "Federal Capital Territory"), ("Gwarinpa", "Federal Capital Territory"),
    ("Ikeja", "Lagos"), ("Victoria Island", "Lagos"), ("Port Harcourt", "Rivers"), ("Maiduguri", "Borno"),
    ("Ado-Ekiti", "Ekiti"), ("Ile-Ife", "Osun"), ("Nnewi", "Anambra"), ("Warri", "Delta"), ("Benin City", "Edo"),
    ("Sokoto", "Sokoto"), ("Zaria", "Kaduna"),
])
def test_cities_map_to_states(city, state):
    assert guess_district(city) == state
    assert CITY_TO_STATE[city.lower().replace("-", " ")] == state


def test_state_names_and_aliases():
    assert guess_district(None, "ANAMBRA STATE, NIGERIA") == "Anambra"
    assert guess_district(None, "FCT") == "Federal Capital Territory"
    assert guess_district("Abuja FCT") == "Federal Capital Territory"
    assert guess_district(None, "Nursing Activity Manager - YOBE - M/F") == "Yobe"


def test_unknown_location_defaults_to_nigeria():
    assert guess_district("Nairobi, Kenya") == "Nigeria"
    assert guess_district(None, None) == "Nigeria"
    assert guess_district("Nigeria") == "Nigeria"


@pytest.mark.parametrize("title,label", [
    ("Staff Nurse", "Nursing & Midwifery"),
    ("Medical Officer", "Doctors"),
    ("Consultant Anaesthetist", "Doctors"),
    ("Pharmacy Officer", "Pharmacy"),
    ("Dental Surgeon", "Dentistry"),
    ("Medical Laboratory Scientist", "Medical Laboratory"),
    ("Radiographer", "Radiography & Imaging"),
    ("Physiotherapist", "Physiotherapy & Rehabilitation"),
    ("Community Health Extension Worker", "Community Health"),
    ("Nutrition Officer", "Nutrition"),
    ("Program Assistant", "Public Health & Programmes"),
    ("Senior Maternal and Newborn Health and Research Advisor", "Public Health & Programmes"),
    ("Hospital Administrator", "Health Administration & Management"),
    ("Corporate Relations / Project Manager", "Health Administration & Management"),
    ("Anaesthetic Technician", "Other"),
    ("Media Manager/Digital Marketer", "Other"),
    ("Cashier", "Other"),
])
def test_professions(title, label):
    assert guess_profession(title) == label
    assert label in PROFESSION_SLUGS


def test_profession_slugs():
    assert profession_slug("Nursing & Midwifery") == "nursing-midwifery"
    assert profession_slug("unknown label") == "other"


@pytest.mark.parametrize("text,label", [
    ("Full-time", "Full-time"), ("Fixed term contract", "Fixed-term"), ("Part time", "Part-time"),
    ("Permanent", "Permanent"), ("NYSC corps member", "Internship"), (None, None), ("", None),
])
def test_contract(text, label):
    assert guess_contract(text) == label


def test_html_to_text_lists_and_entities():
    out = html_to_text("<p>Hello&nbsp;world</p><ul><li>One</li><li>Two</li></ul>")
    assert "Hello world" in out and "- One" in out and "- Two" in out
