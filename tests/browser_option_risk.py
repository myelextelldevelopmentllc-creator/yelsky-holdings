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
        from datetime import date, timedelta
        page.goto(url+"#risk")
        import json
        panel = page.locator("#option-risk")
        panel.locator("summary").first.click()

        def load(data):
            panel.locator('input[type=file]').set_input_files(dict(
                name="synthetic.json", mimeType="application/json", buffer=json.dumps(data).encode()))

        date,expiry="2025-01-02","2026-01-02"
        c=dict(id="C1",expiry=expiry,strike=100,side="Call",bid=10.45,ask=10.46,quantity=2,multiplier=100)
        p=dict(date=date,known=date,instrument="SAMPLE",source="Synthetic close",marketClose="16 ET",
               currency="USD",spot=100,ratePct=5,dividendPct=0,exercise="European",
               quotes=[c,dict(c,id="C2",strike=110,bid=6,ask=6.1,quantity=-1)])
        load(p)
        expect(panel).to_contain_text("2/2 IVs")
        panel.get_by_label("Spot move %").fill("5")
        panel.get_by_label("Vol points").fill("2")
        expect(panel).to_contain_text("Shock P&L")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Vol points").fill("-30")
        expect(panel).to_contain_text("Shock withheld")
        panel.get_by_label("Known through").fill("2024-12-01")
        expect(panel).not_to_contain_text("Synthetic close")
        panel.get_by_label("Known through").fill(date)
        load(dict(p,quotes=[dict(c,bid=0,ask=0)]))
        expect(panel).to_contain_text("Portfolio withheld")
        panel.get_by_text("Clear options").click()
        expect(panel).not_to_contain_text("Portfolio withheld")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
