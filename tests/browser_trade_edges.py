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
        page.goto(url+"#desk")
        page.get_by_role("button", name="MACRO · Economy", exact=True).click()
        panel = page.locator("#country-edges")
        panel.get_by_text("Trade dependencies", exact=False).click()
        edge = dict(partner="CAN",value=30,known="2026-01-01",basis="CIF",evidence="Fixture",confidence="Review",
                    mirror=dict(value=28,known="2026-01-03",basis="FOB",evidence="Mirror"))
        batch = dict(reporter="USA",flow="import",start="2025-01-01",end="2025-12-31",unit="USD",product="Example",
                     edition="Synthetic",total=dict(value=100,known="2026-01-02",evidence="Fixture"),
                     edges=[edge,dict(edge,partner="MEX",value=70,mirror=None,known="2026-01-03")])
        panel.get_by_label("Trade JSON").set_input_files(
            {"name":"trade.json","mimeType":"application/json","buffer":json.dumps(batch).encode()})
        expect(panel).to_contain_text("Partner HHI 5,800")
        expect(panel).to_contain_text("CAN → USA")
        expect(panel).to_contain_text("70%")
        expect(panel.locator("svg text")).to_have_count(3)
        expect(panel.locator("table")).to_have_count(2)
        if width == 1440 and len(sys.argv) > 2:
            panel.evaluate("node => node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Known through").fill("2026-01-02")
        expect(panel.locator("tbody tr")).to_have_count(1)
        expect(panel).not_to_contain_text("MEX")
        expect(panel.locator("tbody")).not_to_contain_text("FOB")
        panel.get_by_text("Clear trade").click()
        expect(panel.locator("table")).to_have_count(0)
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
