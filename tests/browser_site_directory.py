"""Desktop checks on a loopback report. --archive uses saved public data."""
import json
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use a local report")
archive = "--archive" in sys.argv

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        p = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        p.set_default_timeout(40000)
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        p.goto(url+"#identity", wait_until="domcontentloaded")
        root = p.locator("#listing-audit")
        query = root.get_by_label("Find published listings")
        expect(root.get_by_label("Symbol audit JSON")).to_be_hidden()
        query.fill("aapl")
        row = root.locator("tbody tr").first
        expect(row).to_contain_text("0000320193")
        expect(row.locator("a")).to_have_attribute("href", "https://www.sec.gov/edgar/browse/?CIK=0000320193")
        row.locator("button").click()
        expect(query).to_have_value("0000320193")
        query.fill("789019")
        expect(row).to_contain_text("MSFT")
        expect(root).not_to_contain_text("0000320193")
        if archive:
            query.fill("Bank")
            root.get_by_text("More listings").click()
            expect(root.get_by_text("Previous listings")).to_be_enabled()
            query.fill("AAPL")
            expect(root.get_by_text("Previous listings")).to_be_disabled()
        query.fill("")
        expect(root.locator("tbody tr")).to_have_count(0)
        expect(root.get_by_label("Symbol audit JSON")).to_be_hidden()
        assert not errors, errors
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "archive" if archive else "fixture", "passed", flush=True)
        p.close()
    browser.close()
