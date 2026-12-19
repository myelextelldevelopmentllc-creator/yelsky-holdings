"""Desktop integration check against the local synthetic SEC report."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Run against the local Graphite fixture")
real = "--archive" in sys.argv
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(4500)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url+"#models")
        if not real:
            def fixture(route):
                response=route.fetch()
                data=response.json()
                for year in data["history"]:
                    for receipt in year["evidence"].values():
                        receipt["accession"]="0000320193-26-000001"
                route.fulfill(response=response,json=data)
            page.route("**/index-financials/*.json",fixture)
        ticker="MSFT" if real else "AAPL"
        search=page.get_by_role("searchbox",name="Find company for financial model")
        expect(search).to_be_visible(timeout=60000)
        search.fill(ticker)
        page.get_by_role("button",name="Open model",exact=True).click()
        panel=page.locator("#annual-receipts")
        panel.locator("summary").click(timeout=20000)
        body=panel.locator("tbody")
        expect(body.locator("tr")).to_have_count(10)
        expect(body.locator("td").nth(1)).to_have_text("331,839,000,000" if real else "120")
        expect(panel.get_by_label("Fiscal year end").locator("option")).to_have_count(6)
        if real:
            expect(body.locator("a").first).to_have_attribute("href",
                "https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/0001193125-26-323660-index.htm")
        elif len(sys.argv)>2 and width==1440:
            panel.screenshot(path=sys.argv[2])
        view=panel.get_by_label("Statement view")
        view.select_option("Balance")
        expect(body).to_contain_text("758,376,000,000" if real else "100")
        view.select_option("Cash")
        expect(body).to_contain_text("182,935,000,000" if real else "22")
        view.select_option("Ratios")
        expect(body).to_contain_text("66,987,000,000" if real else "16")
        if real:
            expect(body.locator("tr").nth(2).locator("td").nth(1)).to_have_text("34.04")
        panel.get_by_label("Fiscal year end").select_option(index=5)
        expect(body.locator("tr").nth(1).locator("td").nth(1)).to_have_text("—")
        panel.locator("summary").click()
        page.get_by_role("tab",name="Assumptions & forecast").click()
        draft=page.locator("#financial-model-panel input[type=number]").first
        draft.fill("0.123")
        def command(code):
            page.keyboard.press("Control+k")
            query=page.locator("#terminal-command-query")
            query.fill(code)
            query.press("Enter")
        command("MSFT FA")
        command("AAPL FA")
        page.go_back()
        expect(page.locator("#shell-company")).to_contain_text("MSFT")
        page.go_forward()
        expect(page.locator("#shell-company")).to_contain_text("AAPL")
        if page.locator("#shell-command-help").count():
            command("@recent MSFT")
            expect(page.locator("#shell-company")).to_contain_text("MSFT")
            expect(page.locator("#terminal-filing")).to_be_visible()
        command("MODEL")
        expect(draft).to_have_value("0.123")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors,errors
        print(width,ticker,"annual filings, ratios and unsaved model navigation passed")
        page.close()
    browser.close()
