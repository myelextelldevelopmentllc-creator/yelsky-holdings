"""Reconcile the eight SEC statement columns without contacting a provider."""
import csv
from decimal import Decimal
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
import re
import shutil
import sys
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from browser_disclosure_lifecycle import Quiet
from research.report import build_report
from test_research import ResearchTests


def check(browser, origin, width):
    assert urlsplit(origin).hostname == "127.0.0.1" and origin.endswith("/")
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    page.set_default_timeout(15000)
    outside, errors, downloads = [], [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("download", lambda d: downloads.append(d.suggested_filename))

    def intercept(route):
        if route.request.url.startswith(origin):
            return route.continue_()
        outside.append(route.request.url)
        route.abort()

    page.route("**/*", intercept)
    try:
        page.goto(origin + "#models", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady === true", timeout=60000)
        page.get_by_role("button", name="Open model", exact=True).first.click()
        page.get_by_role("tab", name="Three-statement model", exact=True).click()
        panel = page.locator("#filed-gaap-reconciliation")
        panel.locator("summary").focus()
        outside.clear()
        page.keyboard.press("Enter")
        expect(panel).to_contain_text("No import required")
        expect(panel).to_contain_text("Alcatel-Lucent")
        expect(panel).to_contain_text("2007-04-06 17:29:57 ET")
        expect(panel.locator("input[type=file]")).to_have_count(0)
        day = panel.get_by_label("Filed through")
        recorded = panel.get_by_label("Recorded through")
        basis = panel.get_by_label("Availability")
        statement = panel.get_by_label("Statement", exact=True)
        column = panel.get_by_label("Published column")
        export = panel.get_by_role("button", name="Export reconciliation")
        adjustments = panel.get_by_role("region", name="Filed GAAP adjustments")
        arithmetic = panel.get_by_role("region", name="Filed GAAP arithmetic")
        conversion = panel.get_by_role("region", name="Convenience translation")
        report = day.input_value()
        assert report == "2026-12-25"
        day.fill("2007-04-06")
        if width <= 390:
            arithmetic.focus()
            arithmetic.press("ArrowRight")
            page.wait_for_function("""document.querySelector(
                '#filed-gaap-reconciliation [aria-label="Filed GAAP arithmetic"]').scrollLeft > 0""")
        assert panel.locator("a").evaluate_all("""links => links.length === 6 && links.every(link =>
            link.rel === "noopener noreferrer" && link.target === "_blank" &&
            link.href.startsWith("https://www.sec.gov/Archives/edgar/data/886125/000130817907000075/"))""")

        def withdrawn():
            expect(export).to_be_disabled()
            expect(panel.locator("a,table")).to_have_count(0)
            expect(panel).not_to_contain_text("Alcatel-Lucent")
            expect(panel).not_to_contain_text("1.3197")

        basis.select_option("known")
        recorded.fill("2026-12-25")
        withdrawn()
        recorded.fill("2026-12-26")
        expect(export).to_be_enabled()
        for kind, values in [("income", [-590, 763, 550, -780]), ("equity", [19284, 8719, 6864, 25450])]:
            statement.select_option(kind)
            for key, total in zip(["2006-EUR", "2005-EUR", "2004-EUR", "2006-USD"], values):
                column.select_option(key)
                usd = key.endswith("USD")
                diff = -2 if usd and kind == "income" else 0
                expect(adjustments.locator("tbody tr")).to_have_count(16 if kind == "income" else 13)
                expect(arithmetic.locator("tbody td").nth(2)).to_have_text(f"{total:,}")
                expect(arithmetic.locator("tbody td").nth(3)).to_have_text(str(diff))
                expect(conversion).to_have_count(int(usd))
                if diff:
                    expect(panel).to_contain_text("Unresolved difference")
                    expect(conversion).to_contain_text("-1.377")
                    expect(panel).to_contain_text("Note 40 agrees")
                if usd and kind == "equity":
                    expect(panel).to_contain_text("No USD balance sheet")
                    expect(conversion).to_contain_text("0.9052")
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
                links = panel.locator("a").evaluate_all("links => links.map(link => link.href)")
                with page.expect_download() as capture:
                    export.click()
                item = capture.value
                assert item.suggested_filename == f"sec-886125-{kind}-{key}.csv"
                with item.path().open(encoding="utf-8-sig", newline="") as stream:
                    rows = list(csv.DictReader(stream))
                assert len(rows) == (26 if kind == "income" else 20 if usd else 25)
                for row in rows:
                    assert row["Report before"] == report and row["Filed through"] == "2007-04-06"
                    assert row["Recorded through"] == row["Catalogue date"] == "2026-12-26"
                    assert row["CIK"] == "0000886125" and row["Currency"] == key[-3:]
                    assert row["Period start"] == (f"{key[:4]}-01-01" if kind == "income" else "")
                    assert row["Period end"] == f"{key[:4]}-12-31"
                    assert row["Source section"] in links and row["SEC document"] in links and row["SEC index"] in links
                    assert row["Note 38 policy"] in links and "Thales" in row["Reporting scope"]
                    assert all(not re.match(r"^\s*[=+@-]", v) or re.fullmatch(r"-\d+(\.\d+)?", v) for v in row.values())
                    if row["Displayed EUR"]:
                        assert usd and row["USD per EUR"] == "1.3197"
                        check = Decimal(row["Displayed EUR"]) * Decimal("1.3197")
                        assert check == Decimal(row["EUR times rate in USD"])
                        assert Decimal(row["Printed USD less conversion"]) == Decimal(row["Amount"]) - check
                    if row["Basis"] == "Printed dash":
                        assert row["Amount"] == ""
                filed = next(row for row in rows if row["Section"] == "Note 39" and row["Role"] == "U.S. GAAP")
                assert int(filed["Amount"]) == total
                calculated = [int(r["Amount"]) for r in rows if r["Basis"] == "Calculated"]
                assert calculated[1] == total - diff and calculated[-1] == diff

        # Recheck the current controls even if a change event never fired.
        recorded.evaluate("e => e.value = '2026-12-25'")
        export.click()
        withdrawn()
        assert len(downloads) == 8
        basis.select_option("public")
        expect(recorded).to_be_hidden()
        expect(export).to_be_enabled()
        for bad in ("2007-04-05", "", "2026-12-26"):
            day.fill(bad)
            withdrawn()
        day.fill("2007-04-06")
        expect(export).to_be_enabled()
        expect(panel).to_contain_text("25,450")
        assert not errors and not outside, (errors, outside)
        print(width, "eight reconciliations, downloads, date withdrawal and recovery passed", flush=True)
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
