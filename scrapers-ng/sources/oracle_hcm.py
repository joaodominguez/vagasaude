"""Oracle Recruiting Cloud (Oracle HCM "Candidate Experience") career sites of UN agencies and INGOs: Nigeria health posts.

Employers (one tenant each): IOM (fa-evlj-saasfaprod1 / CX_1001), UNFPA (estm / CX_2003), Norwegian Refugee Council
(ekum / CX_2019), Save the Children International (hcri / CX_1).
Endpoints (public REST used by the career pages themselves, no login):
  GET {host}/hcmRestApi/resources/latest/recruitingCEJobRequisitions?finder=findReqs;siteNumber=CX_n,keyword="Nigeria",...
  GET {host}/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?finder=ById;Id="<id>",siteNumber=CX_n
robots.txt (checked 15/12/2026): /robots.txt answers 404 on IOM, UNFPA and Save the Children (no rules published); the guard
treats that as "allowed". Requests >= 2 s apart; the detail call is made only for posts whose title looks like a health role
and whose country is NG. Description = introduction + responsibilities + qualifications as published. IOM puts the real
deadline in the first line ("Apply by: dd/mm/yyyy"): it becomes expires_at; otherwise no deadline is stated.
Today only IOM has a health post (a migration-health physician); the other tenants are kept because their health posts
(Nigeria field clinics, nutrition, SRH) appear there from time to time.
"""
from __future__ import annotations

import re

from common.http import HttpClient
from common.models import BaseScraper, JobPayload
from common.normalize import guess_contract, guess_district, guess_profession, html_to_text
from common.robots import RobotsGuard
from common.sanitize import clip, strip_contacts

TENANTS = [
    {"host": "fa-evlj-saasfaprod1.fa.ocs.oraclecloud.com", "site": "CX_1001", "company": "International Organization for Migration (IOM)"},
    {"host": "estm.fa.em2.oraclecloud.com", "site": "CX_2003", "company": "UNFPA"},
    {"host": "ekum.fa.em2.oraclecloud.com", "site": "CX_2019", "company": "Norwegian Refugee Council (NRC)"},
    {"host": "hcri.fa.em2.oraclecloud.com", "site": "CX_1", "company": "Save the Children International"},
]
API = "hcmRestApi/resources/latest"
HEALTH_RE = re.compile(
    r"(?i)\bhealth|medical|clinic|nurs|midwi|pharmac|nutrition|physician|doctor|\bhiv\b|malaria|tuberculosis|\btb\b|"
    r"immuni|vaccin|epidemi|laborator|sexual and reproductive|\bsrh\b|mental|psychosocial|\bmhpss\b|surveillance")
SKIP_RE = re.compile(r"(?i)driver|cleaner|cook|finance|accountant|procurement|logistic|\bict\b|legal|\bhr\b|security|fleet")


def is_health_title(title: str) -> bool:
    return bool(HEALTH_RE.search(title)) and not SKIP_RE.search(title)


def parse_list(data: dict) -> list[dict]:
    items = (data.get("items") or [{}])[0].get("requisitionList") or []
    return [r for r in items if r.get("PrimaryLocationCountry") == "NG" and r.get("Id") and r.get("Title")]


def _deadline(text: str) -> str | None:
    m = re.search(r"(?i)apply by:?\s*(\d{1,2})/(\d{1,2})/(\d{4})", text or "")
    return f"{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}" if m else None


def parse_detail(detail: dict, listing: dict, tenant: dict) -> JobPayload | None:
    parts = [detail.get("ExternalDescriptionStr"), detail.get("ExternalResponsibilitiesStr"), detail.get("ExternalQualificationsStr")]
    description = strip_contacts(html_to_text("\n".join(p for p in parts if p)))
    if len(description) < 300:
        return None
    place = str(detail.get("PrimaryLocation") or listing.get("PrimaryLocation") or "")
    city = place.split(",")[0].strip() or None
    city = None if city and city.lower() == "nigeria" else city
    title = str(listing["Title"]).strip()
    rid = str(listing["Id"])
    host, site = tenant["host"], tenant["site"]
    flex = str(detail.get("requisitionFlexFields") or "")
    return JobPayload(
        title=title,
        company=tenant["company"],
        location_district=guess_district(city, place),
        location_concelho=city,
        profession=guess_profession(title, fallback=description[:300]),
        specialty=None,
        sector="ngo",
        contract_type=guess_contract(flex + " " + title),
        description=clip(description, 8000),
        requirements=None,
        salary=None,
        application_url=f"https://{host}/hcmUI/CandidateExperience/en/sites/{site}/job/{rid}",
        source="oracle-hcm-ng",
        source_id=f"oracle-{host.split('.')[0]}-{rid}",
        published_at=str(listing.get("PostedDate") or "")[:10] or None,
        expires_at=_deadline(str(detail.get("ShortDescriptionStr") or "")),
    )


class OracleHcmScraper(BaseScraper):
    slug = "oracle-hcm-ng"
    name = "UN agencies and INGOs (Oracle careers), Nigeria health posts"

    def fetch(self) -> list[JobPayload]:
        client = HttpClient()
        guard = RobotsGuard(client)
        jobs: list[JobPayload] = []
        self.last_listings_complete = False
        try:
            complete = True
            for tenant in TENANTS:
                base = f"https://{tenant['host']}/{API}"
                if not guard.allowed(f"{base}/recruitingCEJobRequisitions"):
                    print(f"[robots] disallowed, skipped: {tenant['host']}")
                    complete = False
                    continue
                try:
                    data = client.get_json(f"{base}/recruitingCEJobRequisitions", params={
                        "onlyData": "true", "expand": "requisitionList",
                        "finder": f'findReqs;siteNumber={tenant["site"]},keyword="Nigeria",limit=100,sortBy=POSTING_DATES_DESC'})
                except Exception as exc:  # one tenant down must not hide the others
                    print(f"[oracle-hcm-ng] {tenant['host']}: {exc}")
                    complete = False
                    continue
                for listing in parse_list(data):
                    if not is_health_title(listing["Title"]):
                        continue
                    try:
                        detail = client.get_json(f"{base}/recruitingCEJobRequisitionDetails", params={
                            "onlyData": "true", "expand": "all",
                            "finder": f'ById;Id="{listing["Id"]}",siteNumber={tenant["site"]}'})
                    except Exception as exc:
                        print(f"[oracle-hcm-ng] detail {listing['Id']}: {exc}")
                        complete = False
                        continue
                    job = parse_detail((detail.get("items") or [{}])[0], listing, tenant)
                    if job:
                        jobs.append(job)
            self.last_listings_complete = complete
        finally:
            client.close()
        return jobs
