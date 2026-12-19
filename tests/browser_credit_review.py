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
        def annual(route):
            response = route.fetch()
            data = response.json()
            for row in data["rows"]:
                if row["ticker"] != "AAPL":
                    continue
                row["ticker"] = "SYNTHETIC"
                metrics = dict(cash=20,debt_current=50,operating_income=1,interest_expense=2,
                               current_assets=100,current_liabilities=150,operating_cash=-3,net_income=4,equity=-1)
                row["metrics"].update(metrics)
                row["evidence"].update({k:dict(filed="2026-11-12",tag=k,accession="0000320193-26-000001") for k in metrics})
            route.fulfill(response=response,json=data)
        page.route("**/chunk-*.json",annual)
        page.goto(url+"#universe")
        panel = page.locator("#credit-review")
        panel.locator("summary").click()
        panel.get_by_label("Screen",exact=True).select_option(index=2)
        expect(panel).to_contain_text("1 of")
        panel.get_by_text("SYNTHETIC",exact=True).click()
        expect(panel).to_contain_text("Operating cash flow below zero")
        expect(panel.locator("a")).to_have_count(9)
        if width == 1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Issuer",exact=True).fill("ZZZZ")
        expect(panel.locator("a")).to_have_count(0)
        expect(panel).to_contain_text("0 of")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
