"""Issuer search and explicit handoff. No provider access or real credentials."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use a loopback SEC site.")
archive = "--archive" in sys.argv
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        errors, remote = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))

        def intercept(route):
            if route.request.url.startswith(url):
                return route.continue_()
            remote.append(urlsplit(route.request.url).hostname)
            route.abort()

        page.route("**/*", intercept)
        page.goto(url+"#identity")
        desk = page.locator("#identifier-desk")
        desk.locator("summary").click()
        expect(desk.locator('input[type="file"]')).to_be_hidden()
        field = desk.get_by_label("SEC ticker or CIK")
        batch = page.locator("#bulk-match")
        column = batch.get_by_label("Ticker column")
        rows = desk.locator("tbody tr")
        remote.clear()
        for term in (" msft ", "789019", "0000789019"):
            field.fill(term)
            expect(rows).to_have_count(0)
            field.press("Enter")
            expect(rows).to_have_count(1)
            expect(desk).to_contain_text("1 listing match.")
            expect(rows).to_contain_text("MSFT")
            expect(rows.locator("a")).to_have_attribute("href", "https://www.sec.gov/edgar/browse/?CIK=0000789019")
            if archive:
                expect(rows).to_contain_text("MICROSOFT CORP")
                expect(desk).to_contain_text("2026-12-19")
        desk.get_by_text("Preview MSFT").click()
        expect(column).to_have_value("ticker\nMSFT")
        expect(batch.get_by_role("checkbox")).to_be_disabled()
        expect(batch.get_by_text("Look up batch")).to_be_disabled()
        field.fill("aapl")
        desk.get_by_text("Search SEC").click()
        desk.get_by_text("Preview AAPL").click()
        expect(desk).to_contain_text("Existing batch preserved")
        expect(column).to_have_value("ticker\nMSFT")
        batch.get_by_text("Clear batch").click()
        page.evaluate("localStorage.setItem('yelsky.quote.device','b'.repeat(64))")
        desk.get_by_text("Preview AAPL").click()
        expect(column).to_have_value("ticker\nAAPL")
        expect(batch.get_by_role("checkbox")).to_be_enabled()
        expect(batch.get_by_role("checkbox")).not_to_be_checked()
        expect(batch.get_by_text("Look up batch")).to_be_disabled()
        for term in ("MSFT/AAPL", "000", "78901900000", "9999999999"):
            field.fill(term)
            field.press("Enter")
            expect(rows).to_have_count(0)
        expect(desk).to_contain_text("No match")
        desk.get_by_text("Optional OpenFIGI file review").click()
        expect(desk.locator('input[type="file"]')).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not remote, remote
        page.goto(url+"#terminal")
        expect(field).to_have_value("")
        expect(column).to_have_value("")
        assert not errors, errors
        print(width, "archive" if archive else "fixture", "issuer search, links, isolation and consent passed", flush=True)
        page.close()
    browser.close()
