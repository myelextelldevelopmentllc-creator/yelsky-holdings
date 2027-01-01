"""Check two real builds of the same local test report. No external dependencies."""
from pathlib import Path
import json
import shutil
import sys
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from browser_financials import fixture

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Local reports only")
path = "index-financials/0000320193.json"
with TemporaryDirectory() as temp:
    fixture(Path(temp))
    other = json.loads((Path(temp) / path).read_text())


def packet(route):
    response = route.fetch(max_redirects=0)
    data = response.json()
    assert data["cik"] == other["cik"]
    assert data["snapshot_id"] == other["snapshot_id"]
    assert data["as_of"] == other["as_of"] and data["build_id"] != other["build_id"]
    seen.append(data["build_id"])
    if mode == "missing":
        data.pop("build_id")
    elif mode == "second":
        data = other
    route.fulfill(response=response, json=data)


with sync_playwright() as engine:
    browser = engine.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 390, 320, 1280, 1920, 2560, 3440):
        errors, seen = [], []
        mode = "second"
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.route(url+path, packet)
        page.goto(url+"#models", wait_until="domcontentloaded")
        panel = page.locator("#valuation-studio")

        def choose(name):
            page.get_by_role("searchbox", name="Find company for financial model").fill(name)
            page.get_by_role("button", name="Open model", exact=True).click()

        warnings = ("Historical detail could not be loaded", "Embedded summary only", "DCF withheld")
        for mode in ("second", "missing"):
            before = len(seen)
            choose("AAPL")
            for warning in warnings:
                expect(panel).to_contain_text(warning)
            assert len(seen) > before
            page.get_by_role("tab", name="Historical statements", exact=True).click()
            summary = panel.locator("table.val-table").filter(has=page.get_by_text("Income statement", exact=True))
            expect(summary.locator("th")).to_have_count(2)
            expect(summary.locator("th").last).to_have_text("2026-09-30")
            choose("MSFT")
        mode = "current"
        choose("AAPL")
        page.get_by_role("tab", name="Historical statements", exact=True).click()
        income = panel.locator("table.val-table").filter(has=page.get_by_text("Income statement", exact=True))
        expect(income.locator("th")).to_have_count(6)
        expect(income.locator("th").last).to_have_text("2026-09-30")
        for warning in warnings:
            expect(panel).not_to_contain_text(warning)
        page.get_by_role("tab", name="Extended research").click()
        desk = page.locator("#public-filing-desk")
        compare = desk.get_by_text("Compare with published annual data")
        for mode, text in [("second", "different builds"), ("missing", "unavailable or invalid"),
                           ("current", "same build")]:
            compare.click()
            expect(desk).to_contain_text(text)
        assert len(seen) >= 6 and len(set(seen)) == 1
        assert not errors, errors
        print(width, "foreign and absent build IDs withheld, explicit revision review and recovery passed", flush=True)
        page.close()
    browser.close()
