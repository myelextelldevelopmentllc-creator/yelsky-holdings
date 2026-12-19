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
        seat=dict(base,party="Public party",partyId="D1",role="Director",mandate="Board",committee="Audit",
                  organization="EXAMPLE",verified=True,start="2023-01-01",confirmedThrough="2024-12-31",end=None)
        other=dict(seat,id="External",organization="Second issuer",start="2024-05-01",linkEvidence="Public report")
        load("Appointments",[seat,other])
        expect(panel.locator("table").last).to_contain_text("Second issuer")
        expect(panel.locator("table")).to_have_count(2)
        if width==1440 and len(sys.argv)>2:
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Known through").fill("2025-01-05")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_label("Known through").fill("2025-02-05")
        load("Workforce",[dict(base,scope="Group",geography="US",basis="FTE",period="2024-12-31",status="Reported",count=221.5)])
        expect(panel.locator("tbody")).to_contain_text("221.5")
        load("Appointments",[dict(seat,verified=False)])
        expect(panel.get_by_role("status")).to_contain_text("professional")
        issuer.select_option(label=issuer.locator("option",has_text="MSFT").first.inner_text())
        expect(panel.locator("table")).to_have_count(0)
        expect(file).to_have_value("")
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
