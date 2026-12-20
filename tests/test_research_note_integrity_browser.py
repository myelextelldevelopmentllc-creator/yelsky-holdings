"""No-network regression for simultaneous, unavailable and quota-limited research notes in a built report."""
from functools import partial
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


class ResearchNoteBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_conflicts_and_recovery(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        folder = case.path / "site"
        folder.mkdir()
        build_report(case.db, folder / "index.html", "2026-11-17")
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
        context = browser.new_context(viewport={"width": width, "height": 960}, service_workers="block")
        context.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
        errors = []

        def editor():
            page = context.new_page()
            page.set_default_timeout(10000)
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(origin + "#universe")
            page.locator("#scan-score").fill("0")
            page.get_by_role("button", name="Run scan", exact=True).click()
            page.locator("#rows button:not(.row-star)").first.click()
            field = page.locator("#drawer-content textarea[data-note-editor]")
            expect(field).to_have_count(1)
            return page, field

        try:
            first, mine = editor()
            mine.fill("original")
            key = mine.get_attribute("data-note-editor")
            second, other = editor()
            expect(other).to_have_value("original")
            other.fill("other tab")
            keep = first.get_by_role("button", name="Keep my edit", exact=True)
            use = first.get_by_role("button", name="Use saved note", exact=True)
            expect(use).to_be_visible()
            expect(mine).to_have_value("original")
            mine.fill("new dry edit")
            self.assertEqual(first.evaluate("k => localStorage.getItem(k)", key), "other tab")
            use.click()
            expect(mine).to_have_value("other tab")
            other.fill("another change")
            expect(keep).to_be_visible()
            mine.fill("draft")
            first.evaluate("""key => {
                window.normalWrite = Storage.prototype.setItem;
                Storage.prototype.setItem = function (k, v) {
                    if (k === key) throw new DOMException("Full", "QuotaExceededError");
                    return window.normalWrite.call(this, k, v);
                };
            }""", key)
            keep.click()
            expect(keep).to_be_visible()
            expect(mine).to_have_value("draft")
            expect(first.locator("#drawer-content")).to_contain_text("storage unavailable or full")
            self.assertEqual(first.evaluate("k => localStorage.getItem(k)", key), "another change")
            first.evaluate("() => { Storage.prototype.setItem = window.normalWrite; }")
            keep.click()
            expect(keep).to_have_count(0)
            expect(second.get_by_role("button", name="Use saved note", exact=True)).to_be_visible()
            self.assertEqual(second.evaluate("k => localStorage.getItem(k)", key), "draft")
            first.keyboard.press("Escape")
            first.locator("#rows button:not(.row-star)").first.click()
            expect(mine).to_have_value("draft")
            self.assertFalse(errors, errors)
        finally:
            context.close()


if __name__ == "__main__":
    unittest.main()
