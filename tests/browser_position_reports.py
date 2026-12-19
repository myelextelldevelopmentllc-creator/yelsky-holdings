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
        import json
        page.goto(url)
        panel = page.locator("#market-activity")
        panel.locator("summary").first.click()

        def load(data):
            panel.locator('input[type=file]').set_input_files(dict(
                name="synthetic.json", mimeType="application/json", buffer=json.dumps(data).encode()))

        base=dict(start="2025-01-01",end="2025-01-01",published="2025-01-03",known="2025-01-03",
                  id="A",universe="Sample",source="Synthetic",version="1",citation="Table",definition="Example")
        short=dict(base,kind="shortSales",venue="Venue",shortShares=200,exemptShares=20,totalShares=1000)
        fail=dict(base,kind="failures",security="EX",balance=300,referenceUSD=10)
        pos=dict(base,kind="positions",contract="X",category="Dealer",scope="Futures only",
                 long=30,short=50,spreading=5,openInterest=100)
        load([short,fail,pos])
        expect(panel.locator("table")).to_have_count(3)
        expect(panel).to_contain_text("3,000")
        expect(panel).to_contain_text("-20")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Known through").fill("2025-01-02")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_label("Known through").fill("2025-01-03")
        load([dict(short,totalShares=201)])
        expect(panel).to_contain_text("separate short")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_text("Clear activity").click()
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
