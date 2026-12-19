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
        if not archive:
            series = [[dict(sourceid="2", page=1, pages=1, total=2, lastupdated="2026-01-02"),
                       [dict(countryiso3code="CAN", country=dict(value="Canada"), indicator=dict(id=id),
                             date=year, value=value) for year, value in zip(["2025", "2024"], values)]]
                      for id, values in [("TX.VAL.MRCH.CD.WT", [3, 0]), ("TM.VAL.MRCH.CD.WT", [2, 0])]]
            p.route(url+"world-indicators.json", lambda r: r.fulfill(json=series))
        p.goto(url+"#desk", wait_until="domcontentloaded")
        p.get_by_role("button", name="MACRO · Economy", exact=True).click()
        expect(p.locator("#economy-status")).to_contain_text("World Bank WDI", timeout=40000)
        p.locator("#economy-country-a").select_option("CAN")
        p.locator("#economy-country-b").select_option("")
        year = p.locator("#economy-profile-year")
        year.select_option("2025")
        review = p.locator("#trade-baseline")
        review.locator("summary").click()
        rows = review.locator("tbody tr")
        expect(rows).to_have_count(9 if archive else 1)
        expect(rows.first.locator("td").nth(1)).to_have_text("1,132,270,000,000" if archive else "5")
        expect(rows.first.locator("td").last).to_have_text("2026-12-16" if archive else "2026-01-02")
        if not archive:
            expect(rows.first.locator("td").nth(3)).to_have_text("+5")
        year.select_option("2024")
        if archive:
            review.locator("summary").click()
            expect(rows.first.locator("td").first).to_have_text("2024")
        else:
            expect(review).to_have_count(0)
        p.locator("#global-economy > details > summary").click()
        p.locator("#economy-clear").click()
        expect(review).to_have_count(0)
        assert not errors, errors
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "archive" if archive else "fixture", "passed", flush=True)
        p.close()
    browser.close()
