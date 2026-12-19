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
        page.goto(url+"#models")
        import json
        panel = page.locator("#debt-directory")
        panel.locator("summary").first.click()

        def load(data):
            panel.locator('input[type=file]').set_input_files(dict(
                name="synthetic.json", mimeType="application/json", buffer=json.dumps(data).encode()))

        t,u="2025-03-01T10:00:00Z","2025-03-02T10:30:00Z"
        a=dict(id="A",instrument="T1",issuer="Sample",version="1",replaces=None,known=t,source="Synthetic notice",
               type="Auction",announced=t,settlement="2025-03-05",results=None,reopening=True)
        b=dict(a,version="2",replaces="1",known=u,results=u,tendered=3100000,accepted=1000000,
               allocations=[400000,300000,300000],highYieldPct=4.25)
        load([a,b,dict(a,id="B",type="Bond",issue="2024-01-01",maturity="2027-01-01",couponPct=5,
                       currency="USD",seniority="Senior"),
              dict(a,id="C",issuer="Example",instrument="M1",type="Municipal",category="Annual",event="2025-02-26",filed=t)])
        expect(panel).to_contain_text("3,100,000")
        expect(panel).to_contain_text("Within term")
        expect(panel).to_contain_text("Annual")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Known by UTC").fill("2025-03-02T10:29")
        expect(panel).to_contain_text("Pending")
        expect(panel).not_to_contain_text("3,100,000")
        panel.get_by_label("Instrument or issuer").fill("M1")
        expect(panel).to_contain_text("1 records")
        load([b])
        panel.get_by_label("Known by UTC").fill("2025-03-03T10:29")
        expect(panel).to_contain_text("version order")
        panel.get_by_text("Clear debt").click()
        expect(panel).not_to_contain_text("version order")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
