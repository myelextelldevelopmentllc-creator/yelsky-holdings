"""Smoke test a static Graphite demo locally or at the designated demo hostname."""
import os
import shutil
import sys
from playwright.sync_api import sync_playwright, expect

url = sys.argv[1]
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 390):
        page = browser.new_page(viewport={"width": width, "height": 900})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        response = page.goto(url)
        assert response.status == 200, response.status
        expect(page.get_by_text("GRAPHITE PREVIEW", exact=False).first).to_be_visible()
        page.wait_for_function("window.yelskyReportReady === true")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.locator("html").get_attribute("data-theme") == "dark"
        page.locator('[data-route="universe"]').first.click()
        page.get_by_role("button", name="Run scan", exact=True).click()
        page.locator('[data-route="terminal"]').first.click()
        page.locator("#terminal-search").fill("BRAVO")
        page.locator("#terminal-search-results").evaluate("e => e.parentElement.open=true")
        page.locator("#terminal-search-results button").first.click()
        expect(page.locator("#terminal-selected")).to_contain_text("BRAVO")
        manifest = page.evaluate("async () => (await fetch('/refresh.json')).json()")
        assert manifest["demo"] and manifest["build_commit"] == os.environ["GITHUB_SHA"]
        assert not errors, errors
        print(width, "Graphite demo, build identity, scan and company selection passed")
        page.close()
    browser.close()
