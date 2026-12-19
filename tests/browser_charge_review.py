"""Local UK response fixtures. No credential or external requests."""
import shutil
import sys
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use loopback only.")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440,1280,1920,2560,3440):
        page = browser.new_page(viewport={"width":width,"height":920},service_workers="block")
        errors, calls = [], []
        page.on("pageerror",lambda e: errors.append(str(e)))
        def respond(route):
            if route.request.url.startswith(url):
                return route.continue_()
            if not route.request.url.endswith("/uk-register"):
                return route.abort()
            headers={"Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"Authorization, Content-Type"}
            if route.request.method=="OPTIONS":
                return route.fulfill(status=204,headers=headers)
            data=route.request.post_data_json
            calls.append(data["action"])
            number=data["value"]
            response={"checked":1797292800000}
            if data["action"]=="profile":
                response["profile"]={"id":number,"name":"Synthetic fixture Ltd","type":"ltd","status":"active",
                    "sic":["01000"],"accountsFrom":"2025-01-01","accountsTo":"2025-12-31",
                    "lastAccounts":"2025-12-31" if number=="00000001" else "2025-10-31","accountsType":"group"}
            else:
                response.update(id=number,total=37,charges=[
                    {"number":n, "status":"satisfied" if n%2 else "outstanding","fixed":n==3,
                     "floating":n==4, "created":"2025-01-05","filed":"2025-01-11",
                     "satisfied":"2026-05-01" if n%2 or n==4 else ""} for n in range(1,21)])
            route.fulfill(json=response,headers=headers)
        page.route("**/*",respond)
        page.goto(url+"#identity")
        host=page.locator("#uk-register")
        entry=host.locator("#uk-query")
        entry.fill("00000001")
        lookup=host.get_by_text("Look up number",exact=True)
        lookup.click()
        expect(host).to_contain_text("Filings")
        assert not calls
        page.evaluate("localStorage.setItem('yelsky.quote.device','a'.repeat(64))")
        lookup.click()
        expect(host).to_contain_text("2025-01-01 – 2025-12-31")
        host.get_by_text("Registered charges",exact=True).click()
        panel=page.locator("#uk-charge-review")
        expect(panel).to_contain_text("20 returned of 37")
        expect(panel).to_contain_text("Partial coverage")
        expect(panel).to_contain_text("Check dates")
        expect(panel.locator("a")).to_have_attribute("href","https://find-and-update.company-information.service.gov.uk/company/00000001/charges")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate('e=>e.querySelector("h3").append(" · Synthetic fixture")')
            panel.screenshot(path=sys.argv[2])
        for _ in range(3):
            panel.get_by_text("Next",exact=True).click()
        expect(panel).to_contain_text("Charge · 20")
        expect(panel.get_by_text("Next",exact=True)).to_be_disabled()
        panel.get_by_label("Charge status").select_option("satisfied")
        expect(panel).to_contain_text("1–5 of 10")
        panel.get_by_label("Reported provision").select_option("fixed")
        expect(panel.locator("tbody tr")).to_have_count(1)
        expect(panel).to_contain_text("Charge · 3")
        panel.get_by_label("Reported provision").select_option("floating")
        expect(panel).to_contain_text("No matching charges")
        assert calls==["profile","charges"]
        entry.fill("00000002")
        expect(panel).to_have_count(0)
        lookup.click()
        expect(host).to_contain_text("Conflicting dates")
        expect(host).not_to_contain_text("00000001")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors,errors
        print(width,"profile coverage, conflicts, source links, filters, no extra calls, paging and switch passed",flush=True)
        page.close()
    browser.close()
