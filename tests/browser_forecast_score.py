"""Run against the loopback SEC fixture or its dated WDI archive with --archive."""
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
series = "NY.GDP.MKTP.KD.ZG"
values = [1, 2, 3, -1, 0, 1, 2, 3, 4, 5]
records = [dict(countryiso3code="USA", country=dict(value="United States"),
                indicator=dict(id=series), date=str(2016+i), value=v)
           for i, v in enumerate(values)]
sample = [[dict(sourceid="2", page=1, pages=1, total=len(records),
                lastupdated="2026-01-01"), records]]


def check_download(page, panel, code, span):
    with page.expect_download() as event:
        panel.get_by_text("Export review JSON").click()
    audit = json.loads(event.value.path().read_text())
    assert audit["code"] == code and audit["span"] == span
    assert audit["source"] == "https://data.worldbank.org/indicator/" + series
    assert audit["updated"] == ("2026-12-16" if archive else "2026-01-01")
    assert audit["updated"] <= audit["cutoff"]
    assert audit["pairedYears"] == 10-span
    actual = [r["actual"] for r in audit["rows"]]
    assert actual[-1] is None and audit["rows"][-1]["year"] == 2026
    for i in range(span, 11):
        row = audit["rows"][i]
        assert math.isclose(row["mean"], math.fsum(actual[i-span:i])/span, abs_tol=1e-12)
        assert row["prior"] == actual[i-1]
    for rule in ["mean", "prior"]:
        errors = [r["actual"] - r[rule] for r in audit["rows"][span:-1]]
        metrics = audit[rule]
        assert math.isclose(metrics["mae"], sum(map(abs, errors))/len(errors))
        assert math.isclose(metrics["rmse"], math.sqrt(sum(e*e for e in errors)/len(errors)))
        assert math.isclose(metrics["bias"], sum(errors)/len(errors), abs_tol=1e-12)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        page = browser.new_page(viewport=dict(width=width, height=900), service_workers="block")
        page.set_default_timeout(30000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        unavailable = False

        def serve(route):
            assert "authorization" not in route.request.headers
            if unavailable:
                route.fulfill(status=503, body="")
            elif archive:
                route.continue_()
            else:
                route.fulfill(json=sample)

        page.route(url+"world-indicators.json", serve)
        page.goto(url+"#desk", wait_until="domcontentloaded")
        page.get_by_role("button", name="MACRO · Economy", exact=True).click()
        panel = page.locator("#growth-forecast")
        panel.locator("summary").press("Enter")
        status = panel.get_by_role("status")
        expect(status).to_contain_text("2026 baseline · " + ("2.63%" if archive else "4.00%"))
        expect(status).to_contain_text("7 paired years")
        expect(panel).to_contain_text("Latest revisions only")
        expect(panel.locator("input[type=file]")).to_have_count(0)
        expect(panel.get_by_role("table", name="Annual GDP estimates and errors").locator("tbody tr")).to_have_count(11)
        expect(panel.get_by_role("table", name="Paired historical scores").locator("tbody tr")).to_have_count(2)
        assert panel.bounding_box()["width"] > width * .75
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        check_download(page, panel, "USA", 3)
        panel.get_by_role("combobox", name="Trailing mean", exact=True).select_option("5")
        expect(status).to_contain_text("5 paired years")
        country = panel.get_by_role("combobox", name="Economy", exact=True)
        country.select_option("CAN")
        if archive:
            expect(status).to_contain_text("2026 baseline · 3.30%")
            check_download(page, panel, "CAN", 5)
        else:
            expect(status).to_contain_text("Unavailable due to gaps")
            expect(panel).to_contain_text("No complete estimate and observation pairs")
            expect(panel.locator("table")).to_have_count(1)
        unavailable = True
        reload_button = panel.get_by_text("Reload WDI", exact=True)
        reload_button.click()
        expect(status).to_contain_text("No valid GDP snapshot")
        expect(panel.locator("table")).to_have_count(0)
        expect(panel.get_by_text("Export review JSON")).to_have_count(0)
        unavailable = False
        reload_button.click()
        expect(country).to_be_enabled()
        expect(country).to_have_value("CAN")
        expect(panel.get_by_text("Export review JSON")).to_be_visible()
        assert not errors, errors
        print(width, "archive" if archive else "fixture", "GDP scoring, audit, reload and missingness passed")
        page.close()
    browser.close()
