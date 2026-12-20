"""Cited routes at two cutoffs with existing local decisions only."""
from functools import partial
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import unittest

from research.report import build_report

try:
    from playwright.sync_api import expect, sync_playwright
except ImportError:
    sync_playwright = None


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


class SnapshotDifferenceBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_snapshot_difference(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        folder = case.path / "site"
        folder.mkdir()
        build_report(case.db, folder / "index.html", "2026-12-20", external_data=True)
        with sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(folder))) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    browser = pw.chromium.launch()
                    for width in (390, 1280, 1440, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            self.check(browser, f"http://127.0.0.1:{server.server_port}/", width)
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()


    def check(self, browser, origin, width):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.set_default_timeout(10000)
        page.route("**/*", lambda route: route.continue_()
                   if route.request.url.startswith(origin) else route.abort())
        try:
            page.goto(origin+"#exposure")
            page.wait_for_function("window.yelskyReportReady === true")
            def issuer(n):
                return {"kind": "issuer", "cik": str(n).zfill(10), "name": f"Test issuer {n}"}

            def edge(key, source, target):
                return {"candidate_id": key, "source": issuer(source), "target": issuer(target),
                        "kind": "supplies", "decision": "confirmed",
                        "observed_at": "2018-01-01T00:00:00Z", "reviewed_at": "2018-01-02T00:00:00Z",
                        "reviewer": "Private reviewer", "note": "Private test rationale",
                        "evidence_url": f"https://example.invalid/{key}", "evidence_label": "Test receipt"}

            def upload(rows, name="test.json"):
                ledger = {"format": "yelsky-disclosed-relationships-v1", "decisions": rows}
                page.locator("#exposure-import").set_input_files({
                    "name": name, "mimeType": "application/json",
                    "buffer": json.dumps(ledger).encode()})

            upload([dict(edge("old", 1, 2), valid_until="2018-01-03T00:00:00Z"),
                    edge("common", 1, 4), edge("hop", 4, 2), edge("end", 2, 3),
                    dict(edge("late", 1, 5), reviewed_at="2018-01-03T00:00:00Z")])
            focal = page.locator("#exposure-focal")
            focal.select_option("0000000001")
            through = page.get_by_label("Graph through UTC")
            through.fill("2018-01-04")
            page.get_by_role("combobox", name="Maximum hops", exact=True).select_option("3")
            page.get_by_role("combobox", name="Traverse", exact=True).select_option("out")
            panel = page.locator("#reviewed-snapshot-diff")
            panel.locator("summary").first.click()
            earlier = panel.get_by_label("Earlier snapshot UTC")
            earlier.fill("2018-01-02")
            status = panel.get_by_role("status")
            expect(status).to_contain_text("Route changed 1")
            expect(status).to_contain_text("3 matched")
            entries = panel.locator("tbody tr")
            expect(entries).to_have_count(3)
            panel.get_by_label("Path status").select_option("rerouted")
            expect(entries).to_have_count(1)
            expect(entries).to_contain_text("2 hops")
            expect(entries).to_contain_text("3 hops")
            path_filter = panel.get_by_label("Find party or citation")
            path_filter.fill("Test receipt")  # all steps share this label
            expect(entries).to_have_count(1)
            path_filter.fill("Test issuer 4")
            expect(entries).to_have_count(1)
            panel.get_by_label("Search scope").select_option("edge")
            expect(entries).to_have_count(0)
            panel.get_by_label("Search scope").select_option("paths")
            expect(entries).to_have_count(1)
            path_filter.fill("")
            entries.locator("summary").last.click()
            expect(entries.locator("ol").last.locator("a")).to_have_count(3)
            expect(entries.locator("ol").last.locator("a").first).to_have_attribute(
                "href", "https://example.invalid/common")
            expect(panel).not_to_contain_text("Private")
            entries.get_by_role("button", name="Trace Test issuer 3", exact=True).click()
            expect(focal).to_have_value("0000000003")
            page.get_by_role("group", name="Relationship navigation history").get_by_role(
                "button", name="Back", exact=True).click()
            expect(focal).to_have_value("0000000001")
            expect(entries).to_have_count(1)
            panel.get_by_label("Path status").select_option("entered")
            query = panel.get_by_label("Find party or citation")
            query.fill("Test issuer 5")
            expect(entries).to_have_count(1)
            page.get_by_role("combobox", name="Review cutoff", exact=True).select_option("now")
            expect(entries).to_have_count(0)
            earlier.fill("2018-01-04")
            expect(status).to_contain_text("before the graph date")
            expect(panel.locator("a, table")).to_have_count(0)
            upload([edge("replacement", 6, 7)], "new.json")
            expect(earlier).to_have_value("")
            expect(query).to_have_value("")
            expect(panel.locator("a, table")).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
