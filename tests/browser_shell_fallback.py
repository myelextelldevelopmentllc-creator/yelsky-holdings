"""Preserve a keyboard return path after collapsing the Graphite tool shelf."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
assert urlsplit(url).hostname == "127.0.0.1"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 320, 390, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 900}, service_workers="block")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url+"#terminal", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady", timeout=60000)
        menu = page.locator("#shell-mobile-nav")
        switch = page.locator("#shell-switch")
        launcher = page.locator("#terminal-command-open")
        query = page.locator("#terminal-command-query")
        for mode in ("classic", "v2"):
            if menu.is_visible():
                menu.press("Enter")
            expect(switch).to_be_visible()
            switch.press("Enter")
            expect(page.locator("html")).to_have_attribute("data-shell", mode)
            expect(menu).to_have_attribute("aria-expanded", "false")
            expect(menu if menu.is_visible() else switch).to_be_focused()
            for rapid in (False, True):
                page.keyboard.press("Control+k")
                expect(query).to_be_focused()
                query.fill("AAPL")
                expect(page.locator("#terminal-command-results")).to_contain_text("AAPL")
                if not rapid:
                    query.dispatch_event("keydown", {"key": "Escape", "isComposing": True})
                    expect(query).to_be_focused()
                query.press("Escape")
                expect(query).to_be_hidden()
                expect(launcher).to_be_focused()
        assert not errors, errors
        print(width, "tools, menu focus, classic and directory search, Escape, reopen passed", flush=True)
        page.close()
    browser.close()
