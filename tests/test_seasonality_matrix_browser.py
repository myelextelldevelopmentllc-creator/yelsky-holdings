"""Seasonality grid, selection, local scrolling and signed observations."""
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
import tempfile
from threading import Thread
import unittest

from test_command_desktop import Quiet, sync_playwright


class SeasonalityMatrix(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_matrix(self):
        from browser_financials import fixture
        with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            root = Path(tmp) / "report"
            fixture(root)
            handler = partial(Quiet, directory=str(root))
            with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    browser = pw.chromium.launch()
                    for width in (1440, 390, 1280, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            self.check(browser, f"http://127.0.0.1:{server.server_port}/", width)
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check(self, browser, origin, width):
        from playwright.sync_api import expect
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(20000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
        try:
            page.goto(origin)
            expect(page.locator("#monitor-body button").first).to_be_visible(timeout=30000)
            page.locator("#monitor-search").fill("AAPL")
            page.locator("#monitor-body button").first.click()
            page.locator("#graphite-functions").get_by_text("Charts", exact=True).click()
            page.locator("#gp").get_by_text("Local market data", exact=True).click()
            entry = page.locator("#gp-entry")
            apply = page.get_by_role("button", name="Apply bars", exact=True)

            def replace(rows):
                entry.fill("\n".join(f"{day},{v},{v},{v},{v},200" for day, v in rows))
                apply.click()
                if not detail.evaluate("d=>d.open"):
                    detail.locator("summary").click()

            detail = page.locator("#gp-daily details")
            rows = [("2023-12-29", 100), ("2024-01-31", 110), ("2024-02-29", 110),
                    ("2024-03-28", 99), ("2024-04-30", 100), ("2024-06-28", 101)]
            replace(rows)
            grid = detail.get_by_role("table", name="Monthly close returns", exact=False)
            expect(grid.get_by_role("columnheader")).to_have_count(13)
            cells = grid.get_by_role("row").nth(1).get_by_role("button")
            expect(cells).to_have_text(["+10.00%", "0.00%", "−10.00%", "Gap", "—", "End"] + ["—"]*6)
            # Verify the control actually exposes its cell background. The
            # general toolbar rule previously painted every child opaque.
            colors = cells.evaluate_all("""xs=>xs.slice(0,3).map(b=>[
                getComputedStyle(b).backgroundColor, getComputedStyle(b).backgroundImage,
                getComputedStyle(b.parentElement).backgroundColor])""")
            self.assertEqual([c[0:2] for c in colors], [["rgba(0, 0, 0, 0)", "none"]]*3)
            self.assertEqual([c[2] for c in colors],
                             ["rgb(49, 91, 67)", "rgb(8, 8, 9)", "rgb(112, 52, 61)"])
            for i, text in enumerate(["2023-12-29 to 2024-01-31", "2024-01-31 to 2024-02-29",
                                      "2024-02-29 to 2024-03-28", "Following month missing",
                                      "No observation", "Terminal month"]):
                cells.nth(i).focus()
                cells.nth(i).press("Enter")
                expect(detail.locator("output")).to_contain_text(text)
            replace([(f"{year}-04-30", 100) for year in range(2012, 2025)])
            expect(grid.get_by_role("rowheader")).to_have_count(10)
            detail.get_by_role("button", name="Older years").click()
            expect(grid.get_by_role("rowheader")).to_have_text(["2014", "2013", "2012"])
            detail.get_by_role("button", name="Newer years").click()
            expect(grid.get_by_role("rowheader").first).to_have_text("2024")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            page.get_by_role("button", name="Clear bars", exact=True).click()
            expect(grid).to_have_count(0)
            self.assertFalse(errors)
        finally:
            page.close()
