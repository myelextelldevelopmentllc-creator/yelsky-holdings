"""Serve the generated Graphite policy on loopback. No external services or real accounts."""
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import sys
from threading import Thread
import unittest

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from research import graphite_public
from research.refresh import build_contained_report
from research.screening import run_screens


@contextmanager
def serve(site):
    rule, *fields = (site / "_headers").read_text(encoding="utf-8").splitlines()
    if rule != "/*":
        raise ValueError("Expected one global Cloudflare header rule")

    class Handler(SimpleHTTPRequestHandler):
        def log_message(self, *_args):
            pass

        def end_headers(self):
            for field in fields:
                key, value = field.strip().split(": ", 1)
                self.send_header(key, value)
            super().end_headers()

    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(site))) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/"
        finally:
            server.shutdown()
            thread.join()


class GraphitePolicy(unittest.TestCase):
    def setUp(self):
        from test_sec_market_caps import SecCapTests
        case = SecCapTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        run_screens(case.db, Path("config/screens.json"), "2026-11-17", case.case.path / "scores.csv")
        self.site = case.case.path / "site"
        build_contained_report(case.db, self.site, "2026-11-17")
        self.index = self.site / "index.html"

    def test_unexpected_script_is_never_authorized_by_the_build(self):
        html = self.index.read_text(encoding="utf-8")
        for name, changed in (
            ("missing", html.replace("<script>", "")),
            ("extra", html.replace("</body>", "<ScRiPt>void 0</ScRiPt></body>")),
            ("external", html.replace("<script>", '<script src="other.js">')),
            ("empty", html.split("<script>")[0] + "<script></script></body></html>"),
            ("non-data", html.replace("const report=", "const report=void 0;")),
            ("changed code", html.replace("const $=id=>", "void 0; const $=id=>")),
        ):
            with self.subTest(name=name):
                self.index.write_text(changed, encoding="utf-8")
                with self.assertRaises(ValueError):
                    graphite_public.publish_pages(self.site)
                self.assertFalse((self.site / "_headers").exists())

    def test_chromium_runs_report_and_review_but_refuses_unapproved_scripts(self):
        graphite_public.publish_pages(self.site)
        html = self.index.read_text(encoding="utf-8")
        # Add inert markers *after* the build. None should run under its actual headers.
        (self.site / "extra.js").write_text("window.extraFile=true", encoding="utf-8")
        markers = """<script>window.extraInline=true</script>
          <script src="/extra.js"></script>
          <button id="marker" onclick="window.extraHandler=true">Marker</button>"""
        self.index.write_text(html.replace("</body>", markers + "</body>"), encoding="utf-8")
        with serve(self.site) as origin, sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
            try:
                page = browser.new_page(service_workers="block")
                page.route("**/*", lambda route: route.continue_()
                           if route.request.url.startswith(origin) else route.abort())
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
                    with self.subTest(width=width):
                        page.set_viewport_size({"width": width, "height": 930})
                        page.goto(origin)
                        expect(page.locator("#monitor-body button").first).to_be_visible()
                        page.locator("#monitor-search").fill("AAPL")
                        expect(page.locator("#monitor-body")).to_contain_text("AAPL")
                        page.locator("#marker").evaluate("element => element.click()")
                        self.assertEqual(page.evaluate("() => [!!window.extraInline, !!window.extraFile, "
                                                       "!!window.extraHandler]"), [False, False, False])
                        page.goto(origin + "#storage")
                        expect(page.locator("#pairing-code")).to_be_visible()
                        page.goto("about:blank")
                page.goto(origin + "openfigi-review.html")
                page.locator("#of-candidate-file").set_input_files(
                    {"name": "empty.json", "mimeType": "application/json", "buffer": b"{}"})
                expect(page.locator("#of-status")).to_have_attribute("role", "alert")
                # A changed copy of either authorized script must also be refused.
                marker = "window.changedVersion=true;"
                self.index.write_text(html.replace("<script>", "<script>" + marker), encoding="utf-8")
                page.goto(origin)
                self.assertFalse(page.evaluate("!!window.changedVersion"))
                review = self.site / "openfigi-review.js"
                review.write_text(marker + review.read_text(encoding="utf-8"), encoding="utf-8")
                page.goto(origin + "openfigi-review.html")
                self.assertFalse(page.evaluate("!!window.changedVersion"))
                self.assertFalse(errors)
            finally:
                browser.close()


if __name__ == "__main__":
    unittest.main()
