"""Verify issuer commands, history, field clearing and nested keyboard focus."""
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
import tempfile
from threading import Thread
import unittest

from test_command_desktop import Quiet, sync_playwright


class IssuerCommandGuide(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_command_keys(self):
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
            page.goto(origin + "#desk")
            expect(page.locator("#monitor-body button").first).to_be_visible(timeout=30000)
            cmd = page.locator("#terminal-command-query")
            hint = page.locator("#shell-command-help")

            def issue(text, message):
                page.keyboard.press("Control+k")
                cmd.fill(text)
                expect(page.get_by_role("listbox", name="Matching commands and securities")).to_be_visible()
                expect(hint).to_contain_text(message)
                expect(hint).to_contain_text("SEC filings before")
                expect(cmd).to_be_focused()
                cmd.press("Enter")
                expect(cmd).to_be_hidden()

            page.keyboard.press("Control+k")
            expect(cmd).to_be_focused()
            # Reopen before the browser dispatches the queued close event.
            cmd.evaluate("""query => new Promise(resolve => {
                const dialog = query.closest("dialog");
                dialog.addEventListener("close", () => resolve(true), {once:true});
                query.dispatchEvent(new KeyboardEvent("keydown",
                    {key:"Escape", bubbles:true, cancelable:true}));
                document.getElementById("terminal-command-open").click();
            })""")
            expect(cmd).to_be_focused()
            expect(cmd).to_have_attribute("aria-expanded", "true")
            expect(page.get_by_role("listbox", name="Matching commands and securities")).to_be_visible()
            cmd.press("Escape")
            expect(cmd).to_have_attribute("aria-expanded", "false")
            for query, phrase in (("? WDI", "World Bank annual observations"),
                                  ("? RATES", "Rates are percentages"),
                                  ("? bond yield", "bond cash flows")):
                page.keyboard.press("Control+k")
                cmd.fill(query)
                expect(hint).to_contain_text(phrase)
                expect(hint).to_contain_text("SEC filings before")
                expect(cmd).to_be_focused()
                cmd.press("Escape")
            issue("? GP", "eligible bars")
            issue("MSFT FA", "share source")
            expect(page.locator("#terminal-selected")).to_contain_text("MSFT")
            issue("AAPL US EQUITY ALERT <GO>", "Private rules")
            expect(page.locator("#terminal-alert-security option:checked")).to_contain_text("AAPL")
            self.assertIsNone(page.evaluate("localStorage.getItem('yelsky.terminal.alerts')"))
            issue("MSFT NEWS", "SEC current")
            field = page.locator('#filing-monitor input[aria-label="Issuer"]')
            expect(field).to_be_visible()
            expect(field).to_have_value("0000789019")
            issue("AAPL@NASDAQ NEWS", "AAPL NEWS")
            expect(field).to_have_value("0000320193")
            page.go_back()
            expect(field).to_have_value("0000789019")
            issue("MON", "market monitor")
            search = page.locator("#global-search")
            search.fill("MSFT")
            expect(page.get_by_role("listbox", name="Matching companies")).to_be_visible()
            search.press("Enter")
            overlay = page.locator("#overlay")
            expect(overlay).to_have_attribute("aria-hidden", "false")
            page.keyboard.press("Control+k")
            expect(cmd).to_be_visible()
            cmd.press("Escape")
            expect(overlay).to_have_attribute("aria-hidden", "false")
            page.keyboard.press("Escape")
            expect(overlay).to_have_attribute("aria-hidden", "true")
            search.focus()
            expect(search).to_have_value("")
            search.press("ArrowDown")
            search.press("Enter")
            expect(overlay).to_have_attribute("aria-hidden", "true")
            self.assertIsNone(search.get_attribute("aria-activedescendant"))
            search.fill("MSFT")
            search.press("Enter")
            expect(overlay).to_have_attribute("aria-hidden", "false")
            issue("AAPL FA", "share source")
            expect(overlay).to_have_attribute("aria-hidden", "true")
            expect(page.locator("#terminal-selected")).to_contain_text("AAPL")
            issue("MSFT GP", "eligible bars")
            expand = page.locator("#gp-expand")
            expand.click()
            expect(expand).to_have_attribute("aria-pressed", "true")
            page.keyboard.press("Control+k")
            cmd.press("Escape")
            expect(expand).to_have_attribute("aria-pressed", "true")
            expect(expand).to_be_focused()
            issue("MODEL", "model assumptions")
            expect(expand).to_have_attribute("aria-pressed", "false")
            self.assertFalse(page.locator(".topline").evaluate("node=>node.inert"))
            search.fill("AAPL")
            search.fill("no-such-issuer-12345")
            self.assertIsNone(search.get_attribute("aria-activedescendant"))
            self.assertFalse(errors)
        finally:
            page.close()
