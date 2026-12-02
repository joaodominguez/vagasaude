"""J3: envio duplo site + CMS em common/api_client.py (servidor HTTP local, sem rede real)."""
from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

from common.api_client import ingest_jobs


class _Server:
    def __init__(self, site_status: int = 200, cms_status: int = 200):
        self.calls: list[tuple[str, dict, dict]] = []
        outer = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a):  # silêncio
                pass

            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                outer.calls.append((self.path, dict(self.headers), body))
                status = cms_status if self.path.startswith("/api/site-jobs/ingest") else site_status
                out = json.dumps({"created": 1, "updated": 2, "ignored": 0, "review": 0, "total": 3}).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(out)))
                self.end_headers()
                self.wfile.write(out)

        self.httpd = HTTPServer(("127.0.0.1", 0), H)
        self.url = f"http://127.0.0.1:{self.httpd.server_port}"
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def close(self):
        self.httpd.shutdown()


@pytest.fixture
def env(monkeypatch, tmp_path):
    for k in ("CMS_INGEST_URL", "CMS_INGEST_TENANT", "CMS_INGEST_TOKEN", "CMS_INGEST_LOG"):
        monkeypatch.delenv(k, raising=False)
    monkeypatch.setenv("SCRAPER_API_TOKEN", "site-token")
    return monkeypatch, tmp_path


def _cms_on(mp, url, tmp_path):
    mp.setenv("CMS_INGEST_URL", url)
    mp.setenv("CMS_INGEST_TENANT", "offertesanita-it")
    mp.setenv("CMS_INGEST_TOKEN", "cms-token")
    mp.setenv("CMS_INGEST_LOG", str(tmp_path / "cms-ingest.jsonl"))


def test_sem_cms_so_chama_o_site(env):
    s = _Server()
    try:
        out = ingest_jobs("fonte", [], base_url=s.url)
        assert out["total"] == 3
        assert [c[0] for c in s.calls] == ["/api/ingest"]
    finally:
        s.close()


def test_com_cms_envia_o_mesmo_lote_depois_do_site(env):
    mp, tmp = env
    s = _Server()
    _cms_on(mp, s.url, tmp)
    try:
        out = ingest_jobs("fonte", [], base_url=s.url, expire_missing=False, authoritative=True)
        assert out["total"] == 3
        paths = [c[0] for c in s.calls]
        assert paths[0] == "/api/ingest" and paths[1].startswith("/api/site-jobs/ingest?tenant=offertesanita-it")
        assert s.calls[0][2] == s.calls[1][2]  # payload idêntico
        assert s.calls[1][1]["Authorization"] == "Bearer cms-token"
        assert s.calls[0][1]["Authorization"] == "Bearer site-token"
        line = json.loads((tmp / "cms-ingest.jsonl").read_text().strip())
        assert line["status"] == 200 and line["source"] == "fonte" and line["cms"]["total"] == 3
    finally:
        s.close()


def test_cms_com_erro_nao_parte_a_corrida(env):
    mp, tmp = env
    s = _Server(cms_status=500)
    _cms_on(mp, s.url, tmp)
    try:
        out = ingest_jobs("fonte", [], base_url=s.url)
        assert out["total"] == 3
        assert json.loads((tmp / "cms-ingest.jsonl").read_text().strip())["status"] == 500
    finally:
        s.close()


def test_cms_inacessivel_nao_parte_a_corrida(env):
    mp, tmp = env
    s = _Server()
    _cms_on(mp, "http://127.0.0.1:9", tmp)  # porta fechada
    try:
        out = ingest_jobs("fonte", [], base_url=s.url)
        assert out["total"] == 3
        assert json.loads((tmp / "cms-ingest.jsonl").read_text().strip())["status"] == "erro"
    finally:
        s.close()


def test_site_falha_cms_nao_recebe(env):
    mp, tmp = env
    s = _Server(site_status=500)
    _cms_on(mp, s.url, tmp)
    try:
        with pytest.raises(Exception):
            ingest_jobs("fonte", [], base_url=s.url)
        assert [c[0] for c in s.calls] == ["/api/ingest"]
    finally:
        s.close()
