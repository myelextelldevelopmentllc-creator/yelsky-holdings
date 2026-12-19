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
        panel=page.locator("#issuer-disclosures")
        panel.locator("summary").first.click()
        file=panel.get_by_label("Disclosure JSON")
        def load(mode,rows):
            payload=dict(cik="0000320193",entity="EXAMPLE",linkSource="Synthetic",linkKnown="2024-01-01",
                         permitted=True,publicOnly=True,analysis=mode,rows=rows)
            file.set_input_files(dict(name="test.json",mimeType="application/json",buffer=json.dumps(payload).encode()))
        base=dict(entity="EXAMPLE",source="Synthetic",filed="2025-01-05",known="2025-01-06",
                  id="Award-1",sequence=1,version="v1",replaces=None,currency="USD")
        notice=dict(base,kind="Notice",reference="Public notice",agency="Agency",status="Open",naics="123456",
                    deadline="2025-02-05",relevance="Analyst match")
        edit=dict(notice,sequence=2,version="v2",replaces="v1",known="2025-02-04",deadline="2025-03-05")
        load("Procurement",[edit,notice])
        expect(panel.locator("tbody")).to_contain_text("2025-03-05")
        panel.get_by_label("Show earlier versions").check()
        expect(panel.locator("tbody tr")).to_have_count(2)
        if width==1440 and len(sys.argv)>2:
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Known through").fill("2025-02-03")
        expect(panel.locator("tbody")).not_to_contain_text("2025-03-05")
        award=dict(base,kind="Contract",reference="Contract",agency="Agency",status="Active",awarded="2025-01-03",
                   recipientId="ORG",program="Research",amount=40000)
        load("Procurement",[award])
        expect(panel.locator("tbody")).to_contain_text("40,000")
        spend=dict(base,kind="Lobbying",organizationId="ORG",authority="Agency",topic="Research",
                   start="2024-01-01",end="2024-12-31",amount=21000)
        load("Public affairs",[spend])
        expect(panel.locator("tbody")).to_contain_text("21,000")
        load("Public affairs",[dict(spend,kind="Committee aggregate",aggregate=True,amount=31000)])
        expect(panel.locator("tbody")).to_contain_text("31,000")
        issuer.select_option(label=issuer.locator("option",has_text="MSFT").first.inner_text())
        expect(panel.locator("table")).to_have_count(0)
        expect(file).to_have_value("")
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
