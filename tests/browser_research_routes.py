"""Desktop command navigation. No private file selection or provider lookup."""
from urllib.parse import urlsplit

from playwright.sync_api import expect


def check_research_routes(browser, url):
    assert urlsplit(url).hostname == "127.0.0.1"
    for width in (1280, 1440, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        errors, choosers, lookups = [], [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("filechooser", lambda _: choosers.append(True))

        def local_only(route):
            request = route.request
            if request.url.startswith(url):
                return route.continue_()
            if request.method == "POST" or "openfigi" in request.url.lower():
                lookups.append(request.method)
            route.abort()

        page.route("**/*", local_only)
        page.goto(url)
        expect(page.locator("#monitor-body button").first).to_be_visible(timeout=30000)
        query = page.locator("#terminal-command-query")

        def open_panel(command, selector):
            page.keyboard.press("Control+k")
            query.fill(command)
            expect(page.locator("#terminal-command-results [aria-selected=true]")).to_have_count(1)
            query.press("Enter")
            expect(page.locator("#terminal-command")).to_be_hidden()
            details = page.locator(selector)
            expect(details).to_have_js_property("open", True)
            expect(details.locator(":scope > summary")).to_be_focused()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
            return details

        # The identity panels mount on first visit. No issuer or upload is required.
        open_panel("? futures roll", "#derivative-contracts")
        open_panel("? fund holdings", "#fund-disclosures")
        bulk = open_panel("? bulk ticker", "#bulk-match")
        bulk.locator("textarea").fill("private-placeholder")
        bulk.locator("textarea").blur()
        open_panel("? identifier converter", "#identifier-desk")
        panel = open_panel("? WASDE wheat", "#release-analysis > details")
        expect(panel.get_by_role("button", name="USDA wheat balance")).to_be_visible()
        expect(panel.get_by_role("button", name="USDA wheat sales")).to_be_visible()
        panel.locator(":scope > summary").click()
        open_panel("@recent USDA wheat", "#release-analysis > details")
        assert not page.evaluate("JSON.stringify(localStorage).includes('private-placeholder')")
        assert not errors and not choosers and not lookups, (width, errors, choosers, lookups)
        print(width, "Five desktop research routes, focus and private isolation passed", flush=True)
        page.close()
