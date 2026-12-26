"""Profile, custom selection and source-date checks against loopback data."""
import csv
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
    for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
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
        panel.get_by_label("Economy codes").fill("bra,ind,zaf")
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
        if not archive:
            def edition(code, name, indicator, updated, value):
                return [dict(sourceid="2", page=1, pages=1, total=1, lastupdated=updated),
                        [dict(countryiso3code=code, country=dict(value=name), indicator=dict(id=indicator),
                              date="2025", value=value)]]

            series += [edition("IND", "Later label", "FP.CPI.TOTL.ZG", "2026-01-04", None),
                       edition("ZAF", "Later value", "SP.POP.TOTL", "2026-01-05", 0),
                       edition("WLD", "World", "SP.POP.TOTL", "2026-01-05", 1),
                       edition("CAN", "Outside five", "NY.GDP.MKTP.CD", "2026-01-02", 1)]
            p.locator("#economy-official").click()
            expect(p.locator("#economy-status")).to_contain_text("5 unique")
            through = panel.get_by_label("Universe date")
            all_eligible = panel.get_by_role("button", name="Compare all eligible economies")
            export = panel.get_by_role("button", name="Export cohort CSV")
            through.fill("2026-01-02")
            all_eligible.click()
            expect(rows).to_have_count(5)
            expect(panel).not_to_contain_text("Later label")
            expect(panel).not_to_contain_text("Outside five")
            through.fill("2026-01-04")
            all_eligible.click()
            expect(rows).to_have_count(10)
            expect(panel).to_contain_text("Later label")
            expect(panel).not_to_contain_text("Later value")
            with p.expect_download() as item:
                export.click()
            with item.value.path().open(encoding="utf-8-sig", newline="") as stream:
                saved = list(csv.DictReader(stream))
            assert {r["ISO3"] for r in saved} == {"BRA", "IND"}
            assert "2026-01-05" not in str(saved) and "Later value" not in str(saved)
            assert saved[6]["Start status"] == "Absent" and saved[6]["End status"] == "Unreported"
            assert saved[6]["End WDI update"] == "2026-01-04" and not saved[6]["Start WDI update"]
            through.fill("2026-01-05")
            all_eligible.click()
            expect(rows).to_have_count(15)
            expect(rows.nth(13).locator("td").nth(4)).to_have_text("0")
            assert {r for r in rows.locator("td:first-child").all_text_contents()} == {"BRA","IND","ZAF"}
            series.append(edition("IND", "Conflict", "FP.CPI.TOTL.ZG", "2026-01-04", 5))
            p.locator("#economy-official").click()
            expect(p.locator("#economy-status")).to_contain_text("Previous valid batch retained")
            expect(rows).to_have_count(15)
            expect(export).to_be_enabled()
            expect(panel).not_to_contain_text("Conflict")
            series[-1] = edition("USA", "Invalid series", ["SP.POP.TOTL"], "2026-01-05", 5)
            p.locator("#economy-official").click()
            expect(p.locator("#economy-official")).to_be_enabled()
            expect(p.locator("#economy-status")).to_contain_text("Previous valid batch retained")
            expect(rows).to_have_count(15)
        p.locator("#global-economy > details > summary").click()
        p.locator("#economy-clear").click()
        expect(run).to_be_disabled()
        expect(panel.get_by_label("Economy codes")).to_have_value("")
        assert not errors, errors
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "archive" if archive else "fixture", "passed", flush=True)
        p.close()
    browser.close()
