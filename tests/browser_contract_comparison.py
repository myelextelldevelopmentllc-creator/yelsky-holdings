"""Desktop integration check against the local synthetic SEC report."""
import json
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
        page.goto(url+"#exposure")
        panel = page.locator("#contract-scope")
        panel.locator("summary").first.click()
        a = dict(cik="0000320193", party="Synthetic Components", id="P1", direction="purchase",
                 start="2024-01-01", end="2025-01-01", known="2024-01-02", reviewed="2024-01-05",
                 reviewer="Test reviewer", status="confirmed", citation="Synthetic agreement §3",
                 url="https://example.invalid/contract", currency="USD", value=100, sourcing="sole",
                 country="US", commodity="Copper", regulation="Rule 1", transport="Rail", government="Local")
        peer,shock,middle="0000789019","0000000111","0000000222"
        a.update(basis="Synthetic",complete=True,partyCik=shock,linkCitation="Synthetic link")
        b=dict(a,id="P2",value=300,partyCik=middle,country="GB")
        data=[a,b,dict(a,cik=peer,value=500),dict(a,cik=middle,value=200),dict(b,cik=middle,partyCik="0000000333")]
        panel.get_by_label("Reviewed contracts JSON").set_input_files(
            dict(name="local.json",mimeType="application/json",buffer=json.dumps(data).encode()))
        panel.get_by_label("Issuer CIK").fill(a["cik"])
        panel.get_by_label("Comparison CIK").fill(peer)
        panel.get_by_label("Supplier shock CIK").fill(shock)
        panel.get_by_label("Disruption %").fill("50")
        panel.get_by_label("Known and active on").fill("2024-01-05")
        run=panel.get_by_text("Screen contracts")
        run.click()
        expect(panel).to_contain_text("27.50%")
        expect(panel).to_contain_text("-75.00")
        expect(panel.locator("a")).to_have_count(5)
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Disruption %").fill("120")
        expect(panel.locator("table")).to_have_count(0)
        run.click()
        expect(panel).to_contain_text("between 0 and 100")
        panel.get_by_text("Clear contracts").click()
        expect(panel.get_by_label("Comparison CIK")).to_have_value("")
        expect(panel.get_by_label("Supplier shock CIK")).to_have_value("")
        expect(page.locator("#exposure-export")).to_be_disabled()
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
