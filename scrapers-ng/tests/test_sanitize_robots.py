from common.robots import RobotsRules
from common.sanitize import CONTACT_MARK, clip, strip_contacts


def test_strip_emails_and_phones():
    text = "Send CV to careers@example.com or call +234 803 123 4567 / 08031234567 now."
    out = strip_contacts(text)
    assert "@" not in out and "803" not in out and "0803" not in out
    assert CONTACT_MARK in out


def test_strip_keeps_normal_numbers():
    text = "Salary grade CONMESS 03, 5 years experience, closing 28 December 2026, N950,125.00"
    assert strip_contacts(text) == text


def test_clip():
    assert clip("a b c d e", 5).endswith("...")
    assert clip("short", 50) == "short"


RELIEFWEB = """User-agent: *
Disallow: /core/
Disallow: /search?
Disallow: /*&page=*
Disallow: /*/rss.xml
"""


def test_robots_wildcards():
    r = RobotsRules(RELIEFWEB)
    assert r.allowed("/jobs?advanced-search=%28C175%29_%28T4595%29")
    assert not r.allowed("/jobs?advanced-search=%28C175%29&page=1")
    assert not r.allowed("/jobs/rss.xml")
    assert not r.allowed("/search?query=x")
    assert r.allowed("/job/4241375/nursing-activity-manager-yobe-mf")


def test_robots_allow_overrides_longer_match_and_crawl_delay():
    r = RobotsRules("User-agent: *\nDisallow: /wp-admin/\nAllow: /wp-admin/admin-ajax.php\nCrawl-delay: 10\n")
    assert not r.allowed("/wp-admin/options.php")
    assert r.allowed("/wp-admin/admin-ajax.php")
    assert r.crawl_delay == 10


def test_robots_empty_disallow_allows_everything():
    assert RobotsRules("User-Agent: *\nDisallow:\n").allowed("/anything")


def test_robots_icims_prefix_rules():
    r = RobotsRules("User-agent: *\nDisallow: /jobs/*login\nDisallow: /jobs/candidate\nDisallow: /connect\n")
    assert r.allowed("/jobs/8797/program-assistant/job")
    assert not r.allowed("/jobs/8797/login")
    assert not r.allowed("/jobs/candidate/x")
    assert not r.allowed("/connect/interest")
