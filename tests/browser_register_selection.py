"""Register profile to formation view without requesting a file or an extra lookup."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use a local report")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        p = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        errors, calls = [], []
        p.on("pageerror", lambda e: errors.append(str(e)))

        def receive(route):
            req = route.request
            if req.url.startswith(url):
                return route.continue_()
            if not req.url.endswith("/uk-register"):
                return route.abort()
            headers = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type"}
            if req.method == "OPTIONS":
                return route.fulfill(status=204, headers=headers)
            calls.append(req.post_data_json)
            return route.fulfill(headers=headers, json={"checked": 1751326200000, "profile": {
                "name": "Synthetic North", "id": "SC000001", "sic": ["01110"], "formed": "2014-03-01",
                "type": "ltd", "status": "active", "jurisdiction": "scotland"}})

        p.route("**/*", receive)
        p.goto(url+"#identity", wait_until="domcontentloaded")
        panel = p.locator("#uk-screen")
        panel.get_by_text("Find a register profile").click()
        field = p.locator("#uk-query")
        expect(field).to_be_focused()
        field.fill("sc000001")
        field.press("Enter")
        expect(p.locator("#uk-register")).to_contain_text("Filings")
        assert not calls
        p.evaluate("localStorage.setItem('yelsky.quote.device','a'.repeat(64))")
        field.press("Enter")
        p.get_by_text("Add and view formations").click()
        expect(panel.locator("tbody tr td")).to_have_text(["2014", "1", "0"])
        expect(panel.get_by_label("Company extract")).to_be_hidden()
        assert calls == [{"action": "profile", "value": "SC000001"}]
        panel.get_by_text("Clear list").click()
        expect(panel.locator("tbody tr")).to_have_count(0)
        assert not errors, errors
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "fixture register selection and direct fallback passed")
        p.close()
    browser.close()
