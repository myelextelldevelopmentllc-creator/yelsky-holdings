"""Bounded no-network browser coverage for UK register packet validation and stale UI state."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import time
import unittest
from research.report import build_report
try:
    from playwright.sync_api import expect, sync_playwright
except ImportError:
    sync_playwright=None

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

class UKRecordEligibilityBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright,"requires UI dependencies")
    def test_bounded_register_review(self):
        from test_research import ResearchTests
        case=ResearchTests(); case.setUp(); self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        folder=case.path/"site"; folder.mkdir()
        build_report(case.db,folder/"index.html","2026-11-17",external_data=True)
        with sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists(): self.skipTest("requires Playwright Chromium")
            with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory=str(folder))) as server:
                thread=Thread(target=server.serve_forever,daemon=True); thread.start()
                try:
                    browser=pw.chromium.launch()
                    for viewport in ((390,844),(1280,900),(1440,900),(1920,1080),(2560,1440),(3440,1440)):
                        with self.subTest(viewport=viewport): self.check(browser,server.server_port,viewport)
                    browser.close()
                finally:
                    server.shutdown(); thread.join()

    def check(self,browser,port,viewport):
        page=browser.new_page(viewport={"width":viewport[0],"height":viewport[1]},service_workers="block")
        page.set_default_timeout(15000); errors=[]; calls=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        checked=int(time.time()*1000); endpoint="https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/uk-register"
        headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Authorization, Content-Type",
                 "Access-Control-Allow-Methods":"POST, OPTIONS"}
        def intercept(route):
            if route.request.url.startswith(f"http://127.0.0.1:{port}/"): return route.continue_()
            if route.request.url != endpoint: return route.abort()
            if route.request.method=="OPTIONS": return route.fulfill(status=204,headers=headers)
            calls.append(route.request.post_data_json)
            action=route.request.post_data_json["action"]
            if action=="search": packet={"checked":checked,"matches":[{"id":"01234567","name":"Example Ltd","status":"active"}]}
            elif action=="profile": packet={"checked":checked,"profile":{"id":"01234567","name":"Example Ltd","type":"ltd","status":"active","jurisdiction":"england-wales","formed":"2020-01-01","sic":["62020"],"nextAccounts":"2027-01-01","nextConfirmation":"2027-02-01","accountsOverdue":None,"confirmationOverdue":None}}
            else: packet={"checked":checked,"id":"01234567","total":2,"charges":[{"number":1,"status":"outstanding","type":"nature-of-charge","floating":None,"satisfied":"","created":"2025-01-01","filed":"2025-01-02","fixed":True}]}
            return route.fulfill(json=packet,headers=headers)
        page.add_init_script("localStorage.setItem('yelsky.quote.device','a'.repeat(64))")
        page.route("**/*",intercept)
        try:
            page.goto(f"http://127.0.0.1:{port}/#identity")
            page.locator("#uk-query").fill("Example")
            page.get_by_role("button",name="Find companies",exact=True).click()
            expect(page.locator("#uk-register")).to_contain_text("Example Ltd")
            page.get_by_role("button",name="Example Ltd · 01234567",exact=True).click()
            expect(page.locator("#uk-register")).to_contain_text("Filing deadlines")
            page.get_by_role("button",name="Registered charges",exact=True).click()
            expect(page.locator("#uk-register")).to_contain_text("1 of 2")
            expect(page.locator("#uk-register")).to_contain_text("Partial coverage")
            expect(page.locator("#uk-register")).to_contain_text("Charge · 1 · outstanding")
            page.locator("#uk-query").fill("Different")
            expect(page.locator("#uk-register")).not_to_contain_text("01234567")
            self.assertEqual([x["action"] for x in calls],["search","profile","charges"])
            self.assertFalse(errors,errors)
        finally: page.close()

if __name__=="__main__": unittest.main()
