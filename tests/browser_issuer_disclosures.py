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
    for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(4500)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url+"#investments")
        issuer = page.locator("#investment-security")
        issuer.select_option(label=issuer.locator("option",has_text="AAPL").first.inner_text())
        import json
        panel=page.locator("#issuer-disclosures")
        panel.locator("summary").first.click()
        for name in ("Disclosure JSON", "Known through", "Find disclosures", "Show earlier versions"):
            control = panel.get_by_label(name, exact=True)
            control.focus()
            expect(control).to_be_focused()
            control.scroll_into_view_if_needed()
            expect(control).to_be_in_viewport()
            assert control.evaluate("(el)=>el.getBoundingClientRect().left>=0 && el.getBoundingClientRect().right<=innerWidth"), (name, width)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width
        file=panel.get_by_label("Disclosure JSON")
        def load(mode,rows):
            payload=dict(cik="0000320193",entity="EXAMPLE",linkSource="Synthetic",linkKnown="2024-01-01",
                         analysis=mode,rows=rows)
            file.set_input_files(dict(name="test.json",mimeType="application/json",buffer=json.dumps(payload).encode()))
        base=dict(entity="EXAMPLE",source="Synthetic",filed="2025-01-05",known="2025-01-06",
                  id="Award-1",sequence=1,version="v1",replaces=None,currency="USD")
        award=dict(base,kind="Grant",agency="Example",recipientId="TEST",recipient="Test",program="Research",
                   awarded="2025-01-02",amount=10000,status="Active")
        amendment=dict(award,version="v2",sequence=2,replaces="v1",amount=12000,filed="2025-02-18",known="2025-02-20")
        load("Funding",[award,amendment,dict(award,id="Award-2",amount=5000)])
        expect(panel.locator("table").last).to_contain_text("17,000")
        panel.get_by_label("Show earlier versions").check()
        expect(panel.locator("table").first.locator("tbody tr")).to_have_count(3)
        expect(panel.locator("table").last).to_contain_text("17,000")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Known through").fill("2025-02-19")
        expect(panel.locator("table").last).to_contain_text("15,000")
        expect(panel).not_to_contain_text("v2")
        load("Audit fees",[dict(base,auditor="Test",engagement="Audit",start="2024-01-01",end="2024-12-31",
                                audit=80,related=0,tax=15,other=5)])
        expect(panel.locator("tbody td").nth(11)).to_have_text("20")
        load("Restructuring",[dict(base,action="Share exchange",counterparty="Party",stage="Approved",
                                   stageDate="2025-01-01",terms="Draft")])
        expect(panel).to_contain_text("Approved")
        load("Capital",[dict(base,instrument="Hybrid",balanceDate="2024-12-31",issued=100,
                             outstanding=80,trigger="Threshold",absorption=None)])
        expect(panel).to_contain_text("Threshold")
        issuer.select_option(label=issuer.locator("option",has_text="MSFT").first.inner_text())
        expect(panel.locator("table")).to_have_count(0)
        expect(file).to_have_value("")
        load("Funding",[award])
        expect(panel).to_contain_text("CIK must match")
        expect(panel).not_to_contain_text("Award-1")
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
