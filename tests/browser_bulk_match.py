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
        calls = []
        def intercept(route):
            req = route.request
            headers = {"Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"Authorization"}
            if req.method == "OPTIONS":
                return route.fulfill(status=204, headers=headers)
            symbol = req.url.split("/")[-1]
            calls.append(symbol)
            if symbol == "STOP":
                return route.fulfill(status=429, headers=headers)
            return route.fulfill(headers=headers, json={"symbol":symbol, "checked":1767225600000,
                "candidates":[{"figi":"ABCDEFGHIJKL"},{"compositeFIGI":"MNOPQRSTUVWX"}] if symbol=="AAPL" else []})
        page.route("**/identifiers/*",intercept)
        page.goto(url+"#identity")
        panel = page.locator("#bulk-match")
        panel.locator("summary").click()
        upload = panel.get_by_label("Ticker CSV")
        preview = panel.get_by_text("Preview locally")
        submit = panel.get_by_text("Look up batch")
        column = panel.get_by_label("Ticker column")
        upload.set_input_files({"name":"fixture.csv","mimeType":"text/csv","buffer":b"ticker\nAAPL\n=1+1\nAAPL\nNONE"})
        expect(panel).to_contain_text("Local matches only")
        expect(panel.locator("tbody tr")).to_have_count(4)
        expect(submit).to_be_disabled()
        assert not calls
        page.evaluate("localStorage.setItem('yelsky.quote.device','a'.repeat(64))")
        preview.click()
        panel.get_by_role("checkbox").check()
        assert not calls
        submit.click()
        expect(panel).to_contain_text("2 OpenFIGI results")
        assert calls == ["AAPL","NONE"]
        expect(panel.get_by_text("2 · ambiguous")).to_have_count(2)
        if width == 1440 and len(sys.argv) > 2:
            panel.screenshot(path=sys.argv[2])
        column.fill("ticker\nSTOP\nNEVER")
        expect(panel.locator("table")).to_have_count(0)
        preview.click()
        expect(submit).to_be_disabled()
        panel.get_by_role("checkbox").check()
        submit.click()
        expect(panel).to_contain_text("Stopped after 0")
        assert calls == ["AAPL","NONE","STOP"]
        from io import BytesIO
        from openpyxl import Workbook
        book = Workbook()
        for row in (["ticker"], ["AAPL"], [None], ["TEST"]):
            book.active.append(row)
        def workbook():
            stream = BytesIO()
            book.save(stream)
            upload.set_input_files({"name":"fixture.xlsx","mimeType":"application/octet-stream","buffer":stream.getvalue()})
        workbook()
        expect(panel).to_contain_text("3 rows · 2 distinct")
        expect(submit).to_be_disabled()
        book.active["A3"] = "=1+1"
        workbook()
        expect(panel).to_contain_text("Use CSV up to")
        expect(panel.locator("table")).to_have_count(0)
        assert calls == ["AAPL","NONE","STOP"]
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
