"""Desktop checks on a loopback report. --archive uses saved public data."""
import json
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use a local report")
archive = "--archive" in sys.argv

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        p = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        p.set_default_timeout(40000)
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        if not archive:
            def receipts(route):
                response = route.fetch()
                data = response.json()
                for year in data["history"]:
                    for r in year["evidence"].values():
                        r["accession"] = "0000320193-26-000001"
                route.fulfill(response=response, json=data)
            p.route("**/index-financials/*.json", receipts)
        p.goto(url+"#models", wait_until="domcontentloaded")
        find = p.get_by_role("searchbox", name="Find company for financial model")
        find.fill("MSFT" if archive else "AAPL")
        p.get_by_role("button", name="Open model", exact=True).click()
        panel = p.locator("#annual-receipts")
        panel.locator("summary").first.click()
        view = panel.get_by_label("Statement view")
        view.select_option("Factors")
        rows = panel.locator("tbody tr")
        expect(rows.first.locator("td").nth(1)).to_have_text("17.79" if archive else "20")
        rows.first.locator("summary").click()
        expect(rows.first.locator("a").first).to_have_attribute("target", "_blank")
        date = panel.get_by_label("Factor filings before")
        date.fill("2000-01-01")
        expect(rows).to_have_count(0)
        expect(panel).to_contain_text("No eligible receipts")
        date.fill("2099-12-31")
        expect(rows).to_have_count(0)
        view.select_option("Income")
        expect(panel.get_by_label("Compare prior year")).to_be_visible()
        assert not errors, errors
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "archive" if archive else "fixture", "passed", flush=True)
        p.close()
    browser.close()
