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
        b = dict(a, id="P2", party="Synthetic Supply", value=300, country="GB", sourcing=None)
        data = [a, b, dict(b, id="P3", value=None, country=None), dict(b, id="P4", currency="CAD")]
        panel.get_by_label("Reviewed contracts JSON").set_input_files(
            dict(name="local.json", mimeType="application/json", buffer=json.dumps(data).encode()))
        panel.get_by_label("Issuer CIK").fill(a["cik"])
        panel.get_by_label("Known and active on").fill("2024-01-05")
        run = panel.get_by_text("Screen contracts")
        run.click()
        expect(panel).to_contain_text("25.00%")
        expect(panel).to_contain_text("1 undisclosed")
        expect(panel).to_contain_text("366 / 362")
        expect(panel.locator("a")).to_have_count(4)
        if width == 1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Disclosed sole source only").check()
        expect(panel.locator("table")).to_have_count(0)
        run.click()
        expect(panel.locator("a")).to_have_count(1)
        for name in ["commodity", "currency", "transport", "government", "regulation", "party", "sourcing"]:
            panel.get_by_label("Group by").select_option(name)
            run.click()
            expect(panel).to_contain_text("Group · "+a[name])
        panel.get_by_label("Known and active on").fill("2024-01-04")
        run.click()
        expect(panel).to_contain_text("No matching reviewed contracts")
        panel.get_by_text("Clear contracts").click()
        expect(panel.locator("a")).to_have_count(0)
        expect(page.locator("#exposure-export")).to_be_disabled()
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
