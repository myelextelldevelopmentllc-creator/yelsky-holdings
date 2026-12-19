"""Desktop integration check against the local synthetic SEC report."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Run against the local Graphite fixture")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(4500)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        def add_filings(route):
            response = route.fetch()
            data = response.json()
            for item in data["rows"]:
                item["event_evidence"] = [
                    dict(form="8-K" if i%2 else "425",filing_date=f"2026-11-{i:02d}",
                         accession=f"{item['cik']}-26-{i:06d}") for i in range(1,18)]
            route.fulfill(response=response,json=data)
        page.route("**/chunk-*.json",add_filings)
        page.goto(url+"#news")
        panel = page.locator("#filing-monitor")
        panel.locator("summary").click()
        expect(panel).to_contain_text("32 filings · 16 current reports")
        panel.get_by_text("Next",exact=True).click()
        expect(panel.locator("tbody tr")).to_have_count(12)
        panel.get_by_label("Alert after").fill("2026-11-13")
        expect(panel.locator("tbody tr")).to_have_count(6)
        panel.get_by_label("Form",exact=True).select_option("current")
        expect(panel.locator("tbody tr")).to_have_count(2)
        panel.get_by_role("button",name="0000320193").click()
        expect(panel.locator("tbody tr")).to_have_count(1)
        assert panel.locator("tbody a").get_attribute("href").endswith("/320193/000032019326000015/0000320193-26-000015-index.htm")
        panel.get_by_label("Form",exact=True).select_option("")
        if width == 1440 and len(sys.argv)>2:
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Through").fill("2026-11-17")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_text("Reset filters").click()
        panel.get_by_label("Watched").check()
        expect(panel).to_contain_text("0 filings")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
