"""Review fresh reweighting and separate historical rank exports on loopback."""
import csv
from io import StringIO
import json
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
assert urlsplit(url).hostname == "127.0.0.1"
archive = "--archive-dec25" in sys.argv


def controls(route):
    response = route.fetch()
    data = response.json()
    row = data["rows"][0]
    assert row["ticker"] == "AAPL"
    years = [dict(start=f"{y-1}-10-01", end=f"{y}-09-30", filed=f"{y}-11-01",
                  accession=f"0000320193-{y-2000:02d}-900001", cash=cash, payment=6)
             for y, cash in [(2026, 22), (2025, 16), (2024, 0)]]
    row["cash_basis"] = dict(cik=row["cik"], count=3, periods=years)
    row["selection"]["values"]["fcf_consistency"] = 2/3
    row["screens"]["quality"].update(score=70, rank=1, components={
        "fcf_consistency": dict(value=2/3, percentile=80),
    })
    # The older saved growth component no longer agrees with the proved 60% change.
    row["screens"]["growth"].update(score=61, rank=2, components={
        "fcf_growth_1y": dict(value=0.5, percentile=93),
    })
    route.fulfill(response=response, json=data)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 390, 320, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 980}, service_workers="block")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        if not archive:
            page.route("**/index-data/chunk-*.json*", controls)
        page.goto(url+"#universe", wait_until="domcontentloaded")
        form = page.locator("#scan-form")
        expect(form).to_be_visible(timeout=120000)
        form.get_by_text("Customize factor weights", exact=True).click()
        custom = form.locator("#scan-custom")
        for key, strategy, factor, saved, fresh in [
            ("PPC" if archive else "AAPL", "quality", "fcf_consistency",
             47.7 if archive else 70, None if archive else 80),
            ("SAH" if archive else "AAPL", "growth", "fcf_growth_1y",
             61.1 if archive else 61, None),
        ]:
            form.locator("#scan-strategy").select_option(strategy)
            form.locator("#scan-query").fill(key)
            for scenario in (False, True, False):
                custom.set_checked(scenario)
                if scenario:
                    inputs = form.locator("#scan-weights input")
                    expect(form.locator(f'input[data-factor="{factor}"]')).to_have_count(1)
                    for field in inputs.all():
                        field.fill("1" if field.get_attribute("data-factor") == factor else "0")
                form.get_by_role("button", name="Run scan", exact=True).click()
                with page.expect_download(timeout=30000) as dl:
                    page.locator("#export-scan").click()
                text = dl.value.path().read_bytes().decode("utf-8-sig")
                reader = csv.DictReader(StringIO(text))
                rows = [r for r in reader if r["Ticker"] == key]
                assert len(reader.fieldnames) == 29
                expected = fresh if scenario else saved
                if expected is None:
                    assert not rows, (key, strategy)
                else:
                    assert len(rows) == 1 and float(rows[0]["Score"]) == expected
                    indicators = json.loads(rows[0]["Selection indicators JSON"])
                    assert indicators["fcf_consistency"] == (None if archive else 2/3)
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "stored scores and fresh cash-weight eligibility passed", flush=True)
        page.close()
    browser.close()
