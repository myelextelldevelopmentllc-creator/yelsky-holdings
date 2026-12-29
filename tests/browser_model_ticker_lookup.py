"""Controlled collisions in the local two-issuer browser fixture."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use the local issuer fixture")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for ambiguous in (False, True):
        page = browser.new_page(service_workers="block")
        errors = []
        page.on("pageerror",lambda error: errors.append(str(error)))
        page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())

        def collision(route):
            response = route.fetch()
            data = response.json()
            rows = data if isinstance(data,list) else data["rows"]
            apple = next(r for r in rows if r["ticker"]=="AAPL")
            apple["name"] = "Example MSFT substring"
            if ambiguous:
                apple["ticker"] = "MSFT"
            route.fulfill(response=response,json=data)

        page.route(url+"index-data/chunk-0000.json",collision)
        page.goto(url+"#models")
        page.wait_for_function("window.yelskyReportReady===true")
        studio = page.locator("#valuation-studio")
        query = studio.get_by_label("Find company for financial model",exact=True)
        select = studio.get_by_label("Select company for financial model",exact=True)
        open_model = studio.get_by_role("button",name="Open model",exact=True).first
        query.fill("not-in-the-report")
        expect(open_model).to_be_disabled()
        query.fill(" mSfT ")
        if ambiguous:
            expect(open_model).to_be_disabled()
            expect(select).to_have_value("")
            expect(select.locator("option")).to_have_count(3)
            select.select_option(label=select.locator("option",has_text="0000789019").inner_text())
        else:
            expect(select.locator("option:checked")).to_contain_text("MSFT · Microsoft")
            open_model.click()
        expect(studio.locator(".val-top h2")).to_contain_text("MSFT · Microsoft")
        assert not errors, errors
        print("multiple listings" if ambiguous else "ticker before name","passed",flush=True)
        page.close()
    browser.close()
