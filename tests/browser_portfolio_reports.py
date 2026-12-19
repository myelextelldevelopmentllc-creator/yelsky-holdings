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
        page.goto(url+"#investments")
        issuer = page.locator("#investment-security")
        issuer.select_option(label=issuer.locator("option",has_text="AAPL").first.inner_text())
        import json
        panel = page.locator("#issuer-disclosures")
        panel.locator("summary").first.click()

        def load(data):
            panel.locator('input[type=file]').set_input_files(dict(
                name="synthetic.json", mimeType="application/json", buffer=json.dumps(data).encode()))

        a=dict(entity="Issuer",id="A",version="v1",replaces=None,sequence=1,source="Synthetic",currency="USD",public=True,
               portfolio="Example 1",classification="Fixture",kind="ETF",period="2024-12-31",filed="2025-01-10",
               released="2025-01-12",known="2025-01-14",mapped="2024-12-01",instrument="S",basis="NAV",complete=True,
               positions=[dict(security="S",weightPct=40,shares=200),dict(security="X",weightPct=60,shares=None)])
        b=dict(a,id="B",portfolio="Example 2",kind="Institution",
               positions=[dict(security="S",weightPct=20,shares=120),dict(security="Y",weightPct=80,shares=None)])
        packet=dict(cik="0000320193",entity="Issuer",linkKnown="2024-01-01",linkSource="Synthetic",
                    analysis="Holdings",rows=[a,b])
        load(packet)
        expect(panel).to_contain_text("Overlap %")
        expect(panel.locator("table").last.locator("tbody td").nth(4)).to_have_text("20")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        load(dict(packet,rows=[a,dict(b,complete=False)]))
        expect(panel).to_contain_text("Withheld")
        panel.get_by_label("Known through",exact=True).fill("2025-01-12")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_label("Known through",exact=True).fill("2025-02-01")
        expect(panel).to_contain_text("Withheld")
        issuer.select_option(label=issuer.locator("option",has_text="MSFT").first.inner_text())
        expect(panel).not_to_contain_text("Example 1")
        expect(panel.locator("table")).to_have_count(0)
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
