"""Private disclosure regression against a loopback SEC report."""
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
        page.set_default_timeout(15000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        import json
        page.goto(url+"#identity")
        page.wait_for_function("window.yelskyReportReady === true", timeout=45000)
        panel = page.locator("#disclosure-pairs")
        panel.locator("summary").first.click()
        row = dict(published="2026-01-01",known="2026-01-03",source="Synthetic filing",issuer="Example",document="A",
                   anchor="p. 6",original="公開買付け",english="Tender offer",englishKnown="2026-01-04",
                   englishAnchor="p. 7",translation="human",
                   tender=dict(offer="A",event="offer",bidder="Example",target="Test",terms="Cash",start="2026-02-01",end="2026-02-28"))
        second = dict(row, issuer="Fixture",document="B",tender=None,known="2026-01-06",
                      original="시설자금",english="Equipment",translation="AI",
                      proceeds=dict(placement="private",unit="KRW",use="Equipment",asOf="2025-12-31",planned="15000",actual="12000"))
        panel.get_by_label("Disclosure JSON").set_input_files({"name":"fixture.json","mimeType":"application/json",
            "buffer":json.dumps([second,row]).encode()})
        expect(panel).to_contain_text("Human translation")
        expect(panel).to_contain_text("3000")
        panel.get_by_role("button", name="2", exact=True).click()
        expect(panel).to_contain_text("AI translation")
        if width == 1440 and len(sys.argv) > 2:
            panel.evaluate("node => node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Known through").fill("2026-01-03")
        expect(panel).not_to_contain_text("Equipment")
        expect(panel).to_contain_text("Original only")
        panel.get_by_label("Known through").fill("2026-01-02")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_text("Clear disclosures").click()
        expect(panel.locator("option")).to_have_count(0)
        expect(panel.locator("#public-offer-receipts table,#filed-language-review table")).to_have_count(0)
        panel.locator("#filed-language-review > summary").click()
        expect(panel.locator("#filed-language-review")).to_contain_text("Issuer-filed language versions")
        expect(panel.locator("#filed-language-review")).not_to_contain_text("Synthetic filing")
        expect(panel.locator("#filed-language-review")).not_to_contain_text("AI translation")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
