"""Check reported and derived WDI screens with a fixture or a dated loopback archive."""
import json
import math
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Supply a loopback report")
archive = "--archive" in sys.argv
gdp, growth, cpi = "NY.GDP.MKTP.CD", "NY.GDP.MKTP.KD.ZG", "FP.CPI.TOTL.ZG"


def example():
    batch = []
    for indicator, values in [(gdp, [(80, 100), (0, 0)]), (growth, [(2, 1), (0, 2)]),
                              (cpi, [(8, None), (3, 3)])]:
        records = [dict(indicator=dict(id=indicator), date=date, value=value,
                        countryiso3code=code, country=dict(value=code))
                   for code, pair in zip(("USA", "CAN"), values)
                   for date, value in zip(("2022", "2025"), pair)]
        batch.append([dict(sourceid="2", page=1, pages=1, total=len(records),
                           lastupdated="2026-01-01"), records])
    return batch


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in [1280, 1440, 1920, 2560, 3440]:
        p = browser.new_page(viewport=dict(width=width, height=960), service_workers="block")
        p.set_default_timeout(40000)
        errors = []
        p.on("pageerror", lambda error: errors.append(str(error)))
        p.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        if not archive:
            p.route(url+"world-indicators.json", lambda r: r.fulfill(json=example()))
        p.goto(url+"#desk", wait_until="domcontentloaded")
        p.get_by_role("button", name="MACRO · Economy", exact=True).click()
        status = p.locator("#economy-status")
        expect(status).to_contain_text("21600 unique annual observations" if archive else "12 unique annual observations")
        p.locator("#economy-indicator").select_option(gdp)
        p.locator("#economy-year").select_option("2025")
        span = p.locator("#economy-screen-span")
        span.select_option("3")
        p.locator("#economy-screen-series-0").select_option(gdp)
        p.locator("#economy-screen-value-0").fill("15")
        p.locator("#economy-screen-series-1").select_option(growth)
        p.locator("#economy-screen-direction-1").select_option("max")
        p.locator("#economy-screen-value-1").fill("0")
        run = p.locator("#economy-screen-run")
        run.click()
        output = p.locator("#economy-screen-results")
        expect(output).to_contain_text("Δ pp")
        expect(output).to_contain_text("Δ %")
        if not archive:
            expect(output.locator("details")).to_contain_text("Nonpositive start")
        save = p.locator("#economy-screen-export")
        with p.expect_download() as downloaded:
            save.click()
        audit = json.loads(downloaded.value.path().read_text())
        assert (audit["start"], audit["end"]) == ("2022", "2025")
        assert [x["unit"] for x in audit["criteria"]] == ["%", "pp"]
        assert len(audit["economies"]) == (216 if archive else 2)
        usa = next(e for e in audit["economies"] if e["code"] == "USA")
        assert usa["state"] == "Match"
        level, rate = usa["observations"]
        assert level["updated"] == rate["baseUpdated"] == ("2026-12-16" if archive else "2026-01-01")
        assert math.isclose(level["value"], (30769700000000 / 26054614000000 - 1)*100 if archive else 25)
        assert math.isclose(rate["value"], 2.16138195623856 - 2.52421385073222 if archive else -1)
        output.get_by_role("button", name="USA", exact=True).click()
        expect(p.locator("#economy-country-a")).to_have_value("USA")
        expect(p.locator("#economy-profile-span")).to_have_value("3")
        table = p.locator("#economy-profile-table")
        expect(table).to_contain_text("USA Δ 3Y")
        expect(table).to_contain_text("-0.3628 pp" if archive else "-1 pp")
        p.locator("#economy-profile-span").select_option("5")
        expect(table).to_contain_text("2020 → 2025")
        p.locator("#economy-screen-series-1").select_option(cpi)
        expect(save).to_have_count(0)
        run.click()
        expect(output.get_by_role("button", name="USA", exact=True)).to_have_count(0)
        expect(output.locator("details")).to_contain_text("End unreported")
        span.select_option("0")
        expect(output).to_be_empty()
        expect(save).to_have_count(0)
        run.click()
        expect(save).to_be_visible()
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        p.locator("#global-economy > details > summary").click()
        p.locator("#economy-rights").check()
        p.locator("#economy-import").set_input_files(dict(
            name="private.json", mimeType="application/json", buffer=json.dumps(example()[0]).encode()))
        expect(status).to_contain_text("Imported 4")
        expect(save).to_have_count(0)
        expect(span).to_be_hidden()
        expect(p.locator("#economy-profile-span")).to_be_hidden()
        expect(output).to_be_empty()
        assert not errors, errors
        print(width, "archive" if archive else "fixture", "endpoint comparison, screen, profile, export and private reset passed")
        p.close()
    browser.close()
