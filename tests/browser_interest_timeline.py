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
        p.goto(url+"#investments", wait_until="domcontentloaded")
        issuer = p.locator("#investment-security")
        issuer.select_option(label=issuer.locator("option", has_text="AAPL").first.inner_text())
        parent = p.locator("#issuer-disclosures")
        parent.locator("summary").first.click()
        box = p.locator("#interest-history")
        box.locator("summary").click()
        other = box.get_by_label("Other CIK")
        other.fill("789019")
        expect(box).to_contain_text("filing references")
        source = box.get_by_label("Published filing")
        expect(source.locator("option").first).to_be_attached()
        if archive:
            option = source.locator("option", has_text="0001193125-26-436133")
            source.select_option(value=option.first.get_attribute("value"))
            expect(box.locator("a").first).to_have_attribute("href",
                "https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm")
            parent.get_by_label("Known through").fill("2026-10-27")
            expect(option).to_have_count(0)
        else:
            def record(direction):
                box.get_by_label("Holding direction").select_option(index=direction)
                box.get_by_label("Observation date").fill("2026-01-01")
                box.get_by_label("Reported %").fill("2")
                box.get_by_label("Filing location").fill("Synthetic page")
                box.get_by_text("Record point").click()
            record(0)
            record(1)
            expect(box.locator("tbody tr")).to_have_count(2)
            expect(box.get_by_text("Same date", exact=True)).to_have_count(2)
            parent.get_by_label("Known through").fill("2024-01-01")
            expect(box.locator("tbody tr")).to_have_count(0)
            assert not p.evaluate("JSON.stringify([localStorage,sessionStorage]).includes('Synthetic page')")
        other.fill("320193")
        expect(box).to_contain_text("different published CIK")
        expect(box.locator("a")).to_have_count(0)
        issuer.select_option(label=issuer.locator("option", has_text="MSFT").first.inner_text())
        expect(other).to_have_value("")
        assert not errors, errors
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "archive" if archive else "fixture", "passed", flush=True)
        p.close()
    browser.close()
