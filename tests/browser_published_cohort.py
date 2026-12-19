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
                       [dict(countryiso3code="BRA", country=dict(value="Brazil"), indicator=dict(id="NY.GDP.MKTP.KD.ZG"),
                             date=year, value=value) for year, value in zip(["2025", "2024"], [0, 2])]]]
            p.route(url+"world-indicators.json", lambda r: r.fulfill(json=series))
        p.goto(url+"#desk", wait_until="domcontentloaded")
        p.get_by_role("button", name="MACRO · Economy", exact=True).click()
        expect(p.locator("#economy-status")).to_contain_text("World Bank WDI")
        p.locator("#economy-country-a").select_option("BRA")
        p.locator("#economy-country-b").select_option("")
        p.locator("#economy-profile-year").select_option("2025")
        panel = p.locator("#country-fundamentals")
        run = panel.get_by_text("Compare published indicators")
        run.click()
        rows = panel.locator("tbody tr")
        expect(rows).to_have_count(5)
        expect(rows.first.locator("td").nth(5)).to_have_text("-1.134 pp" if archive else "-2 pp")
        if archive:
            expect(rows.nth(3)).to_contain_text("+813,832 persons")
        panel.get_by_label("Emerging markets list").fill("bra,ind,zaf")
        expect(rows).to_have_count(0)
        run.click()
        expect(rows).to_have_count(15)
        expect(panel).to_contain_text("WDI update "+("2026-12-16" if archive else "2026-01-02"))
        assert rows.nth(3).locator("td").nth(4).evaluate("el=>getComputedStyle(el).whiteSpace==='nowrap'")
        assert panel.evaluate("el=>el.scrollWidth<=el.clientWidth")
        panel.get_by_label("Universe date").fill("2026-01-01")
        run.click()
        expect(rows).to_have_count(0)
        expect(panel).to_contain_text("No eligible WDI")
        p.locator("#global-economy > details > summary").click()
        p.locator("#economy-clear").click()
        expect(run).to_be_disabled()
        expect(panel.get_by_label("Emerging markets list")).to_have_value("")
        assert not errors, errors
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "archive" if archive else "fixture", "passed", flush=True)
        p.close()
    browser.close()
