"""Smoke test for the offline instrument candidate review workspace."""
import json
import shutil
import tempfile
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright


RESEARCH = Path(__file__).resolve().parents[1] / "research"


@contextmanager
def local_server(root: Path):
    class Handler(SimpleHTTPRequestHandler):
        def log_message(self, *_args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(root)))
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        yield f"http://127.0.0.1:{server.server_port}"
    finally:
        server.shutdown()
        server.server_close()


with tempfile.TemporaryDirectory() as temporary:
    temp = Path(temporary)
    candidate_id = "a" * 64
    candidate = {
        "format": "yelsky-openfigi-candidates-v1",
        "snapshot_id": "b" * 64,
        "candidate_count": 1,
        "job_count": 1,
        "jobs": [{
            "job_index": 0,
            "id_type": "TICKER",
            "id_value": "ABC",
            "scope_type": "exchCode",
            "scope": "US",
            "outcome": "matched",
            "message": "",
            "candidates": [{
                "candidate_id": candidate_id,
                "result_index": 0,
                "figi": "BBG000000001",
                "composite_figi": "BBG000000002",
                "share_class_figi": "BBG000000003",
            }],
        }],
    }
    listings = {
        "snapshot_id": "snapshot-fixture",
        "snapshot_observed_at": "2026-11-27T12:00:00Z",
        "listing_count": 1,
        "listings": [{
            "ticker": "ABC", "exchange": "NASDAQ",
            "security_name": "<script>window.injected=true</script> Aster Labs",
            "classification": "candidate_common", "cik": "0000000001",
        }],
    }
    candidate_path = temp / "candidates.json"
    listing_path = temp / "listings.json"
    candidate_path.write_text(json.dumps(candidate), encoding="utf-8")
    listing_path.write_text(json.dumps(listings), encoding="utf-8")

    with local_server(RESEARCH) as base_url, sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, executable_path=shutil.which("chromium"))
        page = browser.new_page(accept_downloads=True)
        page.goto(base_url + "/openfigi-review.html", wait_until="networkidle")
        page.locator("#of-candidate-file").set_input_files(str(candidate_path))
        page.get_by_text("BBG000000001", exact=True).wait_for()
        page.locator("#of-listing-file").set_input_files(str(listing_path))
        page.get_by_text("ABC · NASDAQ", exact=True).wait_for()
        assert page.locator("script").count() == 1
        page.locator("#of-reviewer").fill("Test Analyst")
        page.locator("input[type=url]").fill("https://www.nasdaq.com/market-activity/stocks/abc")
        page.locator("textarea").fill("Confirmed against the primary exchange security page.")
        page.locator("input[type=checkbox]").check()
        page.get_by_role("button", name="Confirm mapping").click()
        page.get_by_text("Decision recorded in this tab: confirmed by Test Analyst.").wait_for()
        with page.expect_download() as download_info:
            page.get_by_role("button", name="Export review ledger").click()
        download = download_info.value
        ledger_path = temp / download.suggested_filename
        download.save_as(str(ledger_path))
        ledger = json.loads(ledger_path.read_text(encoding="utf-8"))
        decision = ledger["decisions"][0]
        assert decision["candidate_id"] == candidate_id
        assert decision["decision"] == "confirmed"
        assert decision["evidence_url"].startswith("https://")
        assert decision["attested"] is True
        assert page.locator("#of-candidates script").count() == 0
        assert page.evaluate("window.injected === true") is False
        page.close()
        from browser_financials import fixture
        from browser_filed_comparison import check_filed_comparison
        report = temp / "annual-statements"
        report.mkdir()
        fixture(report)
        with local_server(report) as url:
            check_filed_comparison(browser, url + "/")
        browser.close()
