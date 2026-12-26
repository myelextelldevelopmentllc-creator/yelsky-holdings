"""Two local public report snapshots with selected Massimo Group SEC amounts in USD."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import tempfile
from threading import Thread
import unittest

from research.database import import_companyfacts, import_submissions
from research.report import build_report

try:
    from playwright.sync_api import expect, sync_playwright
except ImportError:
    sync_playwright = None

CIK = "0001952853"
HISTORY = "index-financials/" + CIK + ".json"
ORIGINAL = "0001641172-25-000763"
AMENDMENT = "0001641172-25-011711"


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def publish(root):
    # Only the transcribed annual amounts and receipt identities are historical.
    # Use the same test listing date for both snapshots and normalized US-GAAP tags.
    from test_research import ResearchTests, meta
    case = ResearchTests()
    case.setUp()
    try:
        db = case.db
        issuer = {"cik": CIK, "name": "Massimo Group"}
        import_submissions(db, issuer, meta(issuer))
        db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        db.execute("UPDATE listing_observations SET ticker='MAMO',cik=?,security_name='Massimo Group' "
                   "WHERE ticker='MSFT'", (CIK,))
        for accession, filed, form, amounts, folder in (
            (ORIGINAL, "2025-03-26", "10-K", (111209142,34343339,6811991,3154207), root),
            (AMENDMENT, "2025-05-20", "10-K/A", (109325742,32459939,5049589,1761909), root / "later"),
        ):
            tags = {}
            names = ("Revenues", "GrossProfit", "OperatingIncomeLoss", "NetIncomeLoss")
            for key, current, previous in zip(names, amounts, (115037544,35911090,12922894,10415225)):
                points = [dict(start=f"{year}-01-01", end=f"{year}-12-31",
                               filed=filed, accn=accession, form=form, val=value)
                          for year, value in ((2024, current), (2023, previous))]
                tags[key] = {"units": {"USD": points}}
            facts = {"cik": 1952853, "facts": {"us-gaap": tags}}
            url = "https://www.sec.gov/Archives/edgar/data/1952853/" + accession.replace("-", "") + "/"
            import_companyfacts(db, facts, meta(facts, url + accession + "-index.htm"))
            folder.mkdir(exist_ok=True)
            build_report(db, folder / "index.html", "2026-11-17", external_data=True)
        return json.loads((root / "later" / HISTORY).read_text())
    finally:
        case.tearDown()


class FilingVintages(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_published_revision(self):
        with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            root = Path(temp)
            later = publish(root)
            self.assertEqual(later["cik"], CIK)
            self.assertEqual(later["history"][0]["period_starts"]["revenue"], "2024-01-01")
            handler = partial(Quiet, directory=temp)
            with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    origin = f"http://127.0.0.1:{server.server_port}/"
                    browser = pw.chromium.launch()
                    for width in (1280, 1440, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            self.check(browser, origin, width, later)
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check(self, browser, origin, width, later):
        page = browser.new_page(viewport={"width":width, "height":960}, service_workers="block")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
        page.set_default_timeout(20000)
        calls = []

        def published(route):
            calls.append(1)
            if len(calls) == 1:
                return route.continue_()
            if len(calls) == 4:
                return route.fulfill(json={**later, "cik": "0000789019"})
            if len(calls) == 5:
                return route.fulfill(status=503)
            if len(calls) == 6:
                return route.fulfill(json={k: v for k, v in later.items() if k != "cik"})
            if len(calls) == 7:
                crossed = json.loads(json.dumps(later))
                crossed["history"][0]["evidence"]["revenue"]["cik"] = "0000789019"
                return route.fulfill(json=crossed)
            if len(calls) == 8:
                disagreement = json.loads(json.dumps(later))
                disagreement["history"][0]["evidence"]["revenue"]["value"] = 1
                return route.fulfill(json=disagreement)
            if len(calls) in (9, 10):
                legacy = json.loads(json.dumps(later))
                for item in legacy["history"]:
                    starts = item.pop("period_starts", {})
                    # Older receipts only carried tag, accession and filing day.
                    # First exercise the current per-line start on its own.
                    if len(calls) == 9:
                        for key, start in starts.items():
                            item["evidence"][key].setdefault("start", start)
                            self.assertEqual(item["evidence"][key]["start"], start)
                    else:
                        item["evidence"] = {
                            key: {k: fact[k] for k in ("tag", "accession", "filed")}
                            for key, fact in item["evidence"].items()
                        }
                return route.fulfill(json=legacy)
            return route.fulfill(json=later)

        page.route(origin + HISTORY, published)
        page.goto(origin + "#models")
        search = page.get_by_role("searchbox", name="Find company for financial model")

        def open_model(symbol):
            search.fill(symbol)
            page.get_by_role("button", name="Open model", exact=True).first.click()
            page.get_by_role("tab", name="Extended research").click()

        open_model("MAMO")
        panel = page.locator("#public-filing-desk")
        expect(panel).to_contain_text("MAMO · SEC snapshot")
        compare = panel.get_by_text("Compare with published annual data")
        before = panel.get_by_label("Filed before")
        before.fill("2025-05-21")
        compare.click()
        expect(panel).to_contain_text("Effect of filing changes")
        expect(panel).to_contain_text("-1,883,400")
        expect(panel).to_contain_text("cannot establish a restatement")
        for term in ("-3.3280%", "-4.9652%", "6.1254%", "4.6188%", "-1.5065"):
            expect(panel).to_contain_text(term)
        for accession in (ORIGINAL, AMENDMENT):
            url = "https://www.sec.gov/Archives/edgar/data/1952853/" + accession.replace("-", "")
            expect(panel.locator('a[href$="' + accession + '-index.htm"]').first).to_have_attribute(
                "href", url + "/" + accession + "-index.htm")
        self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        before.fill("2025-05-20")
        compare.click()
        expect(panel).to_contain_text("No eligible published annual receipts")
        expect(panel.locator('a[href*="' + AMENDMENT + '"]')).to_have_count(0)
        expect(panel).not_to_contain_text("4.6188%")
        before.fill("2025-05-21")
        for _ in range(5):
            with page.expect_response(origin + HISTORY):
                compare.click()
            expect(panel).to_contain_text("unavailable or invalid")
            expect(panel).not_to_contain_text("Effect of filing changes")
        compare.click()
        expect(panel).to_contain_text("-1,883,400")
        expect(panel).to_contain_text("4.6188%")
        compare.click()
        expect(panel).to_contain_text("Period start unavailable")
        expect(panel).to_contain_text("109,325,742")
        expect(panel).not_to_contain_text("-1,883,400")
        expect(panel).not_to_contain_text("Effect of filing changes")
        compare.click()
        expect(panel).to_contain_text("4.6188%")
        open_model("AAPL")
        expect(panel).to_contain_text("AAPL · SEC snapshot")
        expect(panel).not_to_contain_text("4.6188%")
        expect(panel.locator('a[href*="1952853/"]')).to_have_count(0)
        self.assertFalse(errors, errors)
        print(width, "SEC original and amended revenue, margins and receipt isolation passed", flush=True)
        page.close()
