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
        page.goto(url)
        page.locator("#monitor-search").fill("AAPL")
        page.locator("#monitor-body button").first.click()
        page.locator("#graphite-functions").get_by_text("Charts").click()
        import json
        panel = page.locator("#intraday-sample")
        panel.locator("summary").first.click()

        def load(data):
            panel.locator('input[type=file]').set_input_files(dict(
                name="synthetic.json", mimeType="application/json", buffer=json.dumps(data).encode()))

        t,u,end="2026-01-02T10:00:00Z","2026-01-02T10:01:00Z","2026-01-02T10:03:00Z"
        q=dict(id="a",instrument="DEMO",venue="Example",type="quote",time=t,known=t,version=1,cancelled=False,
               bid=99,ask=101,bidShares=3000,askShares=2000,sequence=1)
        a=dict(q,id="b",type="trade",price=100,shares=10,eligible=True)
        b=dict(a,id="c",time=u,known=u,price=110,shares=30)
        p=dict(instrument="DEMO",venue="Example",currency="USD",unit="shares",start=t,end=end,
               source="Synthetic",session="Custom",eligibility="Regular",rows=[q,a,b])
        load(p)
        expect(panel).to_contain_text("Sample VWAP 107.5 USD")
        expect(panel).to_contain_text("Quoted intervals 1/3")
        expect(panel).to_contain_text("Traded intervals 2/3")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Sample interval").select_option("5")
        expect(panel).to_contain_text("Traded intervals 1/1")
        panel.get_by_label("Known by UTC").fill("2026-01-02T10:01")
        expect(panel).to_contain_text("completed UTC window")
        expect(panel).not_to_contain_text("107.5")
        panel.get_by_label("Known by UTC").fill("2026-01-02T10:03")
        load(dict(p,rows=[dict(q,bid=102)]))
        expect(panel).to_contain_text("uncrossed")
        panel.get_by_text("Clear observations").click()
        expect(panel).not_to_contain_text("uncrossed")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
