"""Offline, dated Ellomay 20-Fs in a generated SEC report."""
import csv
from decimal import Decimal
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import sys
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from research.report import build_report
from test_research import ResearchTests


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def check(browser, origin, width):
    assert urlsplit(origin).hostname == "127.0.0.1" and origin.endswith("/")
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    errors, outside, downloads = [], [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("download", lambda item: downloads.append(item.suggested_filename))
    page.set_default_timeout(15000)

    def intercept(route):
        if route.request.url.startswith(origin):
            return route.continue_()
        outside.append(route.request.url)
        route.abort()

    def export(day, expected):
        with page.expect_download() as item:
            save.click()
        assert item.value.suggested_filename == "ellomay-fx-" + day + ".csv"
        with item.value.path().open(encoding="utf-8-sig", newline="") as stream:
            data = list(csv.DictReader(stream))
        assert len(data) == len(expected) == 12
        assert "1234.56" not in str(data)
        for row, display in zip(data, expected):
            assert row["Period end"] == day == row["Fixing date"]
            assert row["Public through"] == through.input_value()
            assert row["Base"] == "EUR" and row["Quote"] == "USD"
            assert row["CIK"] == "0000946394" and row["Units"] == "quote_per_base"
            assert row["Statement link"].endswith("/R3.htm") and row["Rate note"].endswith("/R9.htm")
            product = Decimal(row["EUR thousands"]) * 1000 * Decimal(row["Rate"])
            assert product == Decimal(row["Calculated USD"])
            assert Decimal(row["USD thousands as presented"]) * 1000 - product == Decimal(
                row["Presented less calculated USD"])
            assert display == [row["Statement label"], *(f"{int(row[k]):,}" for k in
                ["EUR thousands", "USD thousands as presented", "Calculated USD",
                 "Presented less calculated USD", "Comparative EUR thousands"]), row["IFRS QName"]]
        return data

    def display():
        return panel.locator("tbody tr").evaluate_all(
            "rs => rs.map(r => Array.from(r.cells,c => c.innerText))")

    page.route("**/*", intercept)
    try:
        page.goto(origin + "#identity", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady === true", timeout=45000)
        panel = page.locator("#statement-fx")
        summary = panel.locator("summary")
        outside.clear()
        summary.focus()
        page.keyboard.press("Enter")
        expect(panel.locator('input[type="file"]')).to_have_count(0)
        through = panel.get_by_label("Public through", exact=True)
        clock = panel.get_by_label("Availability", exact=True)
        known = panel.get_by_label("Recorded through", exact=True)
        choice = panel.get_by_label("Statement fixing", exact=True)
        amount = panel.get_by_label("Local EUR amount", exact=True)
        calc = panel.locator("output")
        save = panel.get_by_role("button", name="Export statement check")
        region = panel.get_by_role("region", name="IFRS balance sheet translation")
        expect(region.locator("tbody tr")).to_have_count(12)
        expect(panel).to_contain_text("1 EUR = 1.174 USD")
        expect(panel).to_contain_text("filed 2026-05-01")
        expect(panel).to_contain_text("2026-04-30T19:32:38-04:00")
        assert panel.locator("a").evaluate_all("""links => links.length === 4 && links.every(link =>
            link.rel === 'noopener noreferrer' && link.target === '_blank' &&
            link.href.startsWith('https://www.sec.gov/Archives/edgar/data/946394/000121390026050533/'))""")
        if width <= 390:
            region.focus()
            page.keyboard.press("ArrowRight")
            page.wait_for_function("document.querySelector('#statement-fx [role=region]').scrollLeft>0")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        amount.fill("1234.56")
        expect(calc).to_have_text("1449.37344 USD")
        latest = export("2025-12-31", display())
        assert latest[4]["Presented less calculated USD"] == "117390"
        amount.fill("1e3")
        expect(calc).to_contain_text("Enter euros")
        amount.fill("-0.01")
        expect(calc).to_have_text("-0.01174 USD")
        choice.select_option("2024-12-31")
        expect(amount).to_have_value("")
        expect(calc).to_have_text("")
        expect(panel).to_contain_text("1 EUR = 1.041 USD")
        expect(panel.locator('a[href*="000121390026050533"]')).to_have_count(0)
        choice.select_option("2025-12-31")
        through.fill("2026-04-30")
        expect(save).to_be_disabled()
        expect(panel.locator("a")).to_have_count(0)
        expect(panel).to_contain_text("exact fixing is unavailable")
        expect(choice.locator("option")).to_have_count(2)
        choice.select_option("2024-12-31")
        old = export("2024-12-31", display())
        assert old[4]["Presented less calculated USD"] == "-24537"
        assert [r["EUR thousands"] for r in old] == [r["Comparative EUR thousands"] for r in latest]
        through.fill("2025-04-29")
        expect(save).to_be_disabled()
        expect(panel.locator("tbody tr")).to_have_count(0)
        through.fill("2026-05-01")
        clock.select_option("known")
        known.fill("2026-12-25")
        expect(panel.locator("a")).to_have_count(0)
        expect(save).to_be_disabled()
        known.fill("2026-12-26")
        expect(region.locator("tbody tr")).to_have_count(12)
        amount.fill("100")
        expect(calc).to_have_text("117.40000 USD")
        summary.click()
        expect(amount).to_have_value("")
        summary.click()
        amount.fill("222")
        page.evaluate("location.hash = 'models'")
        expect(amount).to_have_value("")
        page.evaluate("location.hash = 'identity'")
        expect(panel).to_be_visible()
        through.evaluate("e => e.value='2026-12-25'")
        save.click()
        expect(save).to_be_disabled()
        expect(panel.locator("a")).to_have_count(0)
        assert len(downloads) == 2 and not outside and not errors, (downloads, outside, errors)
        print(width, "EUR and USD, filing clocks, 24 rows, 2 exports and private input reset passed", flush=True)
    finally:
        page.close()


def main():
    case = ResearchTests()
    case.setUp()
    try:
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        folder = case.path / "site"
        folder.mkdir()
        build_report(case.db, folder / "index.html", "2026-12-25", external_data=True)
        with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(folder))) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                with sync_playwright() as pw:
                    browser = pw.chromium.launch(executable_path=shutil.which("chromium") or pw.chromium.executable_path)
                    for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
                        check(browser, f"http://127.0.0.1:{server.server_port}/", width)
                    browser.close()
            finally:
                server.shutdown()
                thread.join()
    finally:
        case.tearDown()


if __name__ == "__main__":
    main()
