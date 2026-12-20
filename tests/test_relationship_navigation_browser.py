"""Check confirmed graph history, reachable paths and a filtered citation download."""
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


class RelationshipNavigationBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_reviewed_paths(self):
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

            def upload_raw(payload, name="raw.json"):
                page.locator("#exposure-import").set_input_files({
                    "name": name, "mimeType": "application/json",
                    "buffer": payload})

            def download(button):
                with page.expect_download() as capture:
                    button.click()
                raw = capture.value.path().read_text(encoding="utf-8")
                self.assertNotIn("Private", raw)
                return json.loads(raw)

            upload([edge("a", 1, 2), edge("b", 2, 3), edge("c", 4, 1)])
            focal = page.locator("#exposure-focal")
            focal.select_option("0000000001")
            graph = page.locator("#exposure-graph")
            links = page.locator("#exposure-edges article")
            expect(links).to_have_count(3)
            history = page.get_by_role("group", name="Relationship navigation history")
            back = history.get_by_role("button", name="Back", exact=True)
            forward = history.get_by_role("button", name="Forward", exact=True)
            export = history.get_by_role("button", name="Export cited paths")
            graph.get_by_role("button", name="Focus Test issuer 3", exact=True).click()
            expect(focal).to_have_value("0000000003")
            expect(links).to_have_count(2)
            back.click()
            expect(focal).to_have_value("0000000001")
            expect(links).to_have_count(3)
            forward.click()
            expect(focal).to_have_value("0000000003")
            back.click()
            through = page.get_by_label("Graph through UTC")
            through.fill("2018-01-01")
            expect(forward).to_be_disabled()
            expect(export).to_be_disabled()
            expect(links).to_have_count(0)
            through.fill("2018-01-03")
            expect(links).to_have_count(3)
            result = download(export)
            self.assertEqual([r["id"] for r in result["links"]], ["a", "c", "b"])
            self.assertEqual(result["links"][2]["path"], ["a", "b"])
            self.assertTrue(result["synthetic"])
            preview = page.locator("#exposure-preview")
            preview.locator("summary").click()
            expect(preview.locator("tbody tr")).to_have_count(2)
            search = preview.get_by_label("Filter register")
            search.fill("Test issuer 4")
            expect(preview.locator("tbody tr")).to_have_count(1)
            save = preview.get_by_role("button", name="Export page citations", include_hidden=True)
            self.assertEqual([r["id"] for r in download(save)["links"]], ["c"])
            search.fill("No matching rows")
            expect(save).to_be_disabled()
            page.evaluate("""() => {
                const native = File.prototype.text;
                window.__pendingRelationshipReads = [];
                File.prototype.text = function() {
                    if (this.name === "slow.json")
                        return new Promise(resolve => window.__pendingRelationshipReads.push(
                            () => native.call(this).then(resolve)));
                    return native.call(this);
                };
            }""")
            upload([edge("slow", 7, 8)], "slow.json")
            status = page.locator("#exposure-status")
            expect(status).to_contain_text("Reading relationship file")
            expect(focal).to_be_disabled()
            expect(page.locator("#exposure-export")).to_be_disabled()
            expect(page.locator("#exposure-evidence")).to_be_empty()
            expect(save).to_be_disabled()
            expect(save).to_be_hidden()
            expect(links).to_have_count(0)
            expect(export).to_be_disabled()
            upload([edge("fast", 5, 6)], "fast.json")
            expect(status).to_contain_text("Loaded 1 cited relationship candidates")
            expect(focal).to_have_value("")
            page.evaluate("""() => Promise.all(window.__pendingRelationshipReads.splice(0)
                              .map(release => release()))""")
            expect(focal.locator("option[value='0000000005']")).to_have_count(1)
            expect(focal.locator("option[value='0000000007']")).to_have_count(0)
            expect(page.locator("#exposure-status")).to_contain_text("Loaded 1 cited relationship candidates")
            upload([edge("duplicate", 5, 6), edge("duplicate", 6, 7)], "duplicate.json")
            expect(links).to_have_count(0)
            expect(page.locator("#exposure-status")).to_contain_text("duplicate_candidate_id")
            upload_raw(b'{"invalid":', "malformed.json")
            expect(status).to_contain_text("Invalid JSON")
            expect(export).to_be_disabled()
            upload_raw(b"x" * (1_000_001), "oversized.json")
            expect(links).to_have_count(0)
            expect(page.locator("#exposure-status")).to_contain_text("file_size_limit")
            upload([edge("other", 5, 6)])
            expect(status).to_contain_text("Loaded 1 cited relationship candidates")
            expect(focal).to_have_value("")
            expect(back).to_be_disabled()
            expect(forward).to_be_disabled()
            expect(export).to_be_disabled()
            expect(links).to_have_count(0)
            upload([edge("slow", 7, 8)], "slow.json")
            expect(status).to_contain_text("Reading relationship file")
            page.locator("#exposure-clear").click()
            page.evaluate("""() => Promise.all(window.__pendingRelationshipReads.splice(0)
                              .map(release => release()))""")
            expect(status).to_contain_text("decisions cleared")
            expect(focal).to_be_disabled()
            expect(page.get_by_role("button", name="Review Coca-Cola competition disclosure")).to_be_visible()
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
