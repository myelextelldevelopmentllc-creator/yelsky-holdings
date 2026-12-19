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
        page.goto(url+"#identity")
        panel = page.locator("#commodity-codes")
        panel.locator("summary").first.click()
        row = dict(source="HS",edition="2017",original="010001",target="HS",destination="2022",converted="010002",
                   start="2022-01-01",end=None,known="2022-01-01",citation="Synthetic crosswalk",relation="partial")
        rows = [row,dict(row,converted="010003",known="2024-01-01"),dict(row,original="010004")]
        panel.get_by_label("Correspondence JSON").set_input_files(
            {"name":"fixture.json","mimeType":"application/json","buffer":json.dumps(rows).encode()})
        expect(panel).to_contain_text("Local table loaded")
        panel.get_by_label("Original edition").fill("2017")
        panel.get_by_label("Original code").fill("010001")
        panel.get_by_label("Target edition").fill("2022")
        find = panel.get_by_text("Find mappings")
        find.click()
        expect(panel).to_contain_text("ambiguous · shared destination")
        expect(panel.locator("tbody tr")).to_have_count(2)
        if width == 1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Known through").fill("2023-12-31")
        expect(panel.locator("table")).to_have_count(0)
        find.click()
        expect(panel.locator("tbody tr")).to_have_count(1)
        panel.get_by_label("Target system").select_option("SITC")
        find.click()
        expect(panel).to_contain_text("Unsupported")
        panel.get_by_text("Clear table").click()
        expect(panel.locator("table")).to_have_count(0)
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
