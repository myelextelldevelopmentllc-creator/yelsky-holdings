"""Check fresh screens and CSVs against the unchanged December 25 SEC report on loopback."""
import csv
import json
import math
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def run(browser, origin, width):
    page = browser.new_page(viewport={"width": width, "height": 975}, service_workers="block")
    page.set_default_timeout(30000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
    page.route_web_socket("**/*", lambda ws: ws.close())
    page.goto(origin, wait_until="domcontentloaded")
    page.wait_for_function("window.yelskyReportReady===true", timeout=90000)
    page.keyboard.press("Control+k")
    command = page.locator("#terminal-command-query")
    command.fill("EQS")
    command.press("Enter")
    query = page.locator("#scan-query")
    query.fill("MMM 3M")
    strategy = page.locator("#scan-strategy")
    export = page.locator("#export-scan")

    def check(n, ticker=None):
        expect(export).to_be_disabled()
        page.get_by_role("button", name="Run scan", exact=True).click()
        expect(page.locator("#scan-metadata")).to_contain_text(f"5,804 candidates evaluated · {n} matches")
        expect(page.locator("#rows .row-star")).to_have_count(n)
        with page.expect_download() as data:
            export.click()
        with data.value.path().open(encoding="utf-8-sig", newline="") as stream:
            reader = csv.DictReader(stream, strict=True)
            rows = list(reader)
        assert len(reader.fieldnames) == 29 and len(rows) == n
        if not n:
            return
        row, = rows
        assert row["Ticker"] == ticker and row["Financial cutoff"] == "2026-12-25"
        values = json.loads(row["Selection indicators JSON"])
        if ticker == "MMM":
            assert float(row["Saved growth score"]) == 41.57
            assert int(row["Saved growth rank"]) == 1337
            assert row["Saved quality score"] == row["Saved quality rank"] == ""
            assert values["revenue_growth_consistency"] is None and values["revenue_cagr_5y"] is None
            assert math.isclose(values["operating_margin"], 4629/24948)
            assert math.isclose(values["revenue_cagr_3y"], (24948/26161)**(365.25/1096)-1)
        else:
            assert ticker == "MSFT" and values["revenue_cagr_5y"] > 0

    strategy.select_option("growth")
    check(1, "MMM")
    page.get_by_text("Institutional selection indicators", exact=True).click()
    for key, amount in (("revenue_cagr_5y", "-5"), ("revenue_growth_consistency", "40")):
        field = page.locator(f'#scan-form [data-indicator="{key}"]')
        field.fill(amount)
        check(0)
        field.fill("")
    short = page.locator('#scan-form [data-indicator="revenue_cagr_3y"]')
    short.fill("-2")
    check(1, "MMM")
    short.fill("")
    strategy.select_option("quality")
    page.get_by_text("Customize factor weights", exact=True).click()
    page.locator("#scan-custom").check()
    for weight in page.locator("#scan-weights input[data-factor]").all():
        weight.fill("1" if weight.get_attribute("data-factor") == "operating_margin_stability" else "0")
    check(0)
    page.locator("#scan-custom").uncheck()
    strategy.select_option("event_driven")
    check(1, "MMM")
    strategy.select_option("growth")
    query.fill("MSFT ")
    check(1, "MSFT")
    assert not errors, errors
    print(width, "growth, missing thresholds, stability-only, event and issuer switch · 7 files", flush=True)
    page.close()


if __name__ == "__main__":
    url = sys.argv[1].rstrip("/") + "/"
    if urlsplit(url).hostname != "127.0.0.1":
        raise SystemExit("Expected a loopback archive comparison")
    with sync_playwright() as pw:
        instance = pw.chromium.launch(executable_path=shutil.which("chromium"))
        for size in (1440, 320, 390, 1280, 1920, 2560, 3440):
            run(instance, url, size)
        instance.close()
