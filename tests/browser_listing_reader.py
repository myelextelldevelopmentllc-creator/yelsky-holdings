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
        from test_listing_history import ListingHistoryTests, audit_symbol
        case = ListingHistoryTests()
        try:
            case.setUp()
            audit = audit_symbol(case.db, as_of="2026-01-04T00:00:00Z", ticker="AAA")
        finally:
            case.doCleanups()
        page.goto(url+"#identity")
        panel = page.locator("#listing-audit")
        def upload(data):
            panel.get_by_label("Symbol audit JSON").set_input_files(
                {"name":"synthetic.json","mimeType":"application/json","buffer":json.dumps(data).encode()})
        panel.locator("summary").click()
        upload(audit)
        expect(panel.locator("tbody tr")).to_have_count(8)
        expect(panel).to_contain_text("conflicting CIKs")
        if width == 1440 and len(sys.argv) > 2:
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Through UTC").fill("2026-01-02")
        expect(panel.locator("tbody tr")).to_have_count(4)
        expect(panel).not_to_contain_text("New issuer")
        expect(panel).not_to_contain_text("conflicting")
        upload({})
        expect(panel).to_contain_text("Invalid symbol audit")
        expect(panel.locator("table")).to_have_count(0)
        upload(audit)
        expect(panel.locator("tbody tr")).to_have_count(4)
        panel.get_by_text("Clear audit").click()
        expect(panel.locator("table")).to_have_count(0)
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
