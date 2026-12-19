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
        calls=[]

        def respond(route):
            if route.request.url.startswith(url):
                return route.continue_()
            if route.request.url.endswith("/uk-register"):
                headers={"Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"Authorization, Content-Type"}
                if route.request.method=="OPTIONS":
                    return route.fulfill(status=204,headers=headers)
                calls.append(route.request.post_data_json)
                return route.fulfill(headers=headers,json={"checked":1751326200000,"profile":{
                    "name":"Synthetic Profile","id":"00445790","sic":["01000"],"formed":"2013-01-01",
                    "type":"ltd","status":"active","jurisdiction":"wales","nextAccounts":"2025-06-30",
                    "accountsOverdue":True,"nextConfirmation":"2025-07-01","confirmationOverdue":False}})
            route.abort()

        page.route("**/*",respond)
        page.goto(url+"#identity")
        panel=page.locator("#uk-register")
        entry=page.locator("#uk-query")
        entry.fill("00445790")
        panel.get_by_text("Look up number").click()
        expect(panel).to_contain_text("Filings")
        assert not calls
        page.evaluate("localStorage.setItem('yelsky.quote.device','a'.repeat(64))")
        panel.get_by_text("Look up number").click()
        expect(panel).to_contain_text("Due today")
        expect(panel).to_contain_text("1 day past date")
        expect(panel).to_contain_text("Overdue")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_text("Add to screener").click()
        screen=page.locator("#uk-screen")
        screen.get_by_label("View",exact=True).select_option("deadlines")
        expect(screen.locator("tbody tr")).to_have_count(2)
        expect(screen).to_contain_text("Companies House · 2025-07-01")
        entry.fill("00445791")
        expect(panel).not_to_contain_text("Due today")
        text=("CompanyNumber,CompanyName,CompanyCategory,CompanyStatus,Accounts.NextDueDate,ConfStmtNextDueDate\n"
              "SC000001,Synthetic,ltd,Active,30/06/2025,01/07/2025")
        screen.get_by_text("Optional UK extract").click()
        screen.get_by_label("Extract date").fill("2025-07-01")
        screen.get_by_label("Company extract").set_input_files(
            dict(name="test.csv",mimeType="text/csv",buffer=text.encode()))
        screen.get_by_text("Load CSV",exact=True).click()
        expect(screen).to_contain_text("Loaded local extract")
        screen.get_by_label("View",exact=True).select_option("deadlines")
        expect(screen).to_contain_text("Local CSV · 2025-07-01")
        expect(screen).to_contain_text("Not supplied")
        expect(screen).not_to_contain_text("Overdue")
        assert calls==[{"action":"profile","value":"00445790"}]
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
