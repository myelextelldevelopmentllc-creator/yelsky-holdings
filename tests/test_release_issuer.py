"""Desktop replay of EDGAR disclosure through ingestion, report and Graphite.

Public reference https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/msft-20260930.htm
The surrounding local listings are a test harness, not a recovered market snapshot.
"""
import csv
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import tempfile
from threading import Thread
import unittest

from research.database import import_companyfacts, import_submissions
from research.report import build_report
from research.screening import run_screens
from research.sec_market_caps import select_shares

try:
    from playwright.sync_api import expect, sync_playwright
except ImportError:
    sync_playwright = None

ACCESSION = "0001193125-26-436133"
INDEX = ("https://www.sec.gov/Archives/edgar/data/789019/"
         "000119312526436133/0001193125-26-436133-index.htm")
COUNT = 7426194552
CIK = "0000789019"


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def replay(root):
    from test_research import ResearchTests, meta
    harness = ResearchTests()
    harness.setUp()
    try:
        db = harness.db
        db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        point = dict(end="2026-10-22", val=COUNT, filed="2026-10-28", form="10-Q", accn=ACCESSION)
        facts = {"cik": 789019, "facts": {"dei": {
            "EntityCommonStockSharesOutstanding": {"units": {"shares": [point]}}}}}
        # Note 2 is presented in millions. Companyfacts supplies whole shares.
        # These are quarterly weighted averages, distinct from the DEI cover fact.
        quarter = dict(start="2026-07-01", end="2026-09-30", filed="2026-10-28",
                       form="10-Q", accn=ACCESSION, fy=2027, fp="Q1")
        facts["facts"]["us-gaap"] = {
            tag: {"units": {"shares": [dict(quarter, val=millions * 1_000_000)]}}
            for tag, millions in (
                ("WeightedAverageNumberOfSharesOutstandingBasic", 7426),
                ("WeightedAverageNumberOfDilutedSharesOutstanding", 7446),
            )
        }
        import_companyfacts(db, facts, meta(facts, INDEX))

        def generate(folder, as_of):
            run_screens(db, Path("config/screens.json"), as_of, root / (folder + ".csv"))
            build_report(db, root / folder / "index.html", as_of, external_data=True)

        # Incomplete submissions index must not suppress independent DEI evidence.
        generate("shares-only", "2026-11-17")
        filing = dict(cik=CIK, name="Microsoft Corporation", tickers=["MSFT"], exchanges=["Nasdaq"],
                      filings={"recent": {"accessionNumber": [ACCESSION], "form": ["10-Q"],
                               "filingDate": ["2026-10-28"], "reportDate": ["2026-09-30"],
                               "primaryDocument": ["msft-20260930.htm"]}})
        import_submissions(db, filing, meta(filing, INDEX))
        for date in ("2026-10-22", "2026-10-27", "2026-10-28"):
            if select_shares(db, CIK, date)[0] is not None:
                raise AssertionError("Share disclosure visible before prior-day cutoff")
        generate("filed", "2026-10-28")
        generate("eligible", "2026-10-29")
    finally:
        harness.tearDown()


class MicrosoftShareSource(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_issuer_source_and_cutoff(self):
        with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            root = Path(temp)
            replay(root)
            handler = partial(Quiet, directory=temp)
            with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    origin = f"http://127.0.0.1:{server.server_port}/"
                    browser = pw.chromium.launch()
                    for width in (1280, 1440, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            self.check(browser, origin, width, "eligible")
                            if width == 1440:
                                self.check(browser, origin, width, "shares-only")
                                self.check(browser, origin, width, "filed")
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check(self, browser, origin, width, folder):
        page = browser.new_page(viewport={"width": width, "height": 920}, service_workers="block")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
        page.goto(origin + folder + "/")
        expect(page.locator("#monitor-body button").first).to_be_visible(timeout=30000)
        page.locator("#monitor-search").fill("MSFT")
        with page.expect_download() as download:
            page.locator("#monitor-export").click()
        with open(download.value.path(), encoding="utf-8-sig") as stream:
            row = next(csv.DictReader(stream))
        self.assertEqual(row["ticker"], "MSFT")
        page.locator("#monitor-body button").first.click()
        expect(page.locator("#terminal-selected")).to_contain_text("MSFT")
        panel = page.locator("#terminal-filing")
        link = panel.locator("a", has_text="Open share-count filing index")
        bridge = panel.locator("#eps-share-bridge")
        if folder != "eligible":
            expect(bridge).to_have_count(0)
        if folder == "filed":
            self.assertFalse(row["share_filing"])
            expect(link).to_have_count(0)
            expect(panel).not_to_contain_text(ACCESSION)
            expect(panel).not_to_contain_text("7,426,194,552")
        else:
            self.assertEqual(float(row["reported_shares"]), COUNT)
            self.assertEqual((row["observed"], row["filed"], row["share_filing"]),
                             ("2026-10-22", "2026-10-28", INDEX))
            expect(link).to_be_visible()
            expect(link).to_have_attribute("href", INDEX)
            expect(panel).to_contain_text("7,426,194,552")
            expect(panel).to_contain_text("2026-10-22 / 2026-10-28")
            if folder == "eligible":
                expect(panel).to_contain_text("2026-10-28 / 2026-09-30")
                expect(bridge).to_be_visible()
                expect(bridge.locator("tbody tr")).to_have_count(1)
                expect(bridge.locator("tbody td")).to_have_text([
                    "2026-07-01 to 2026-09-30", "7,426,000,000", "7,446,000,000",
                    "20,000,000", "0.27%",
                ])
                expect(bridge).to_contain_text("SEC 10-Q · " + ACCESSION + " · Filed 2026-10-28")
                expect(bridge).not_to_contain_text("7,426,194,552")
            else:
                expect(panel).not_to_contain_text("2026-10-28 / 2026-09-30")
        page.keyboard.press("Control+k")
        query = page.locator("#terminal-command-query")
        query.fill("AAPL US EQUITY FA")
        expect(page.locator("#terminal-command-results [aria-selected=true]")).to_be_visible()
        query.press("Enter")
        expect(page.locator("#terminal-selected")).to_contain_text("AAPL")
        expect(panel).to_be_visible()
        self.assertNotIn(ACCESSION, panel.inner_html())
        expect(link).to_have_count(0)
        expect(bridge).to_have_count(0)
        self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        self.assertFalse(errors)
        print(width, folder, "MSFT Note 2 EPS denominator and DEI separation passed", flush=True)
        print(width, folder, "MSFT official DEI replay and issuer change passed", flush=True)
        page.close()
