"""Check the selected SEC allocations on a loopback report, without importing data."""
import csv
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
from browser_offer_exports import Quiet
from research.report import build_report
from test_research import ResearchTests


def check(browser, origin, width):
    if urlsplit(origin).hostname != "127.0.0.1" or not origin.endswith("/"):
        raise ValueError("Supply a loopback report")
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    page.set_default_timeout(15000)
    errors, outside = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def intercept(route):
        if route.request.url.startswith(origin):
            return route.continue_()
        outside.append(route.request.url)
        route.abort()

    page.route("**/*", intercept)
    try:
        page.goto(origin + "#identity", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady === true", timeout=60000)
        parent = page.locator("#disclosure-pairs")
        parent.locator(":scope > summary").click()
        expect(parent.get_by_label("Disclosure JSON")).to_be_hidden()
        panel = parent.locator("#sec-proceeds-allocations")
        panel.locator("summary").focus()
        outside.clear()
        page.keyboard.press("Enter")
        expect(panel).to_contain_text("No import required")
        selection = panel.get_by_label("Financing", exact=True)
        day = panel.get_by_label("Financing filed through")
        save = panel.get_by_role("button", name="Export allocations")
        table = panel.get_by_role("region", name="Financing allocations")
        history = panel.get_by_role("region", name="Financing source history")

        def download():
            with page.expect_download() as event:
                save.click()
            item = event.value
            assert item.suggested_filename == f"sec-1889823-{selection.input_value()}-allocations-{day.input_value()}.csv"
            with item.path().open(encoding="utf-8-sig", newline="") as handle:
                rows = list(csv.DictReader(handle))
            assert rows and len(rows) == table.locator("tbody tr").count()
            links = history.locator("a").evaluate_all("nodes => nodes.map(n => n.href)")
            assert all(url.startswith("https://www.sec.gov/Archives/edgar/data/1889823/") for url in links)
            through = day.input_value()
            for row in rows:
                assert row["Report before"] == "2026-12-25" and row["Filed through"] == through
                assert row["SEC documents"].split(" | ") == links[::2]
                assert row["SEC indexes"].split(" | ") == links[1::2]
                assert all(d <= through for d in row["Filed"].split(" | "))
                assert all(not re.match(r"^\s*[=+@-]", v) or re.fullmatch(r"-\d+", v) for v in row.values())
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            return rows

        expect(panel).to_contain_text("KWESST Micro Systems Inc.")
        expect(panel).to_contain_text("CAD 1 difference")
        expect(history).to_contain_text("2024-12-27 21:52:01")
        if width <= 390:
            table.focus()
            table.press("ArrowRight")
            page.wait_for_function("document.querySelector('#sec-proceeds-allocations .tablewrap').scrollLeft > 0")
        public = download()
        assert len(public) == 10
        assert public[6]["Plan less used CAD"] == "-882061" and public[8]["Plan less used CAD"] == "2243840"
        assert public[-1]["Used CAD"] == "15019911" and public[-1]["Use through"] == "2023-09-30"
        day.fill("2024-01-19")
        expect(panel).not_to_contain_text("1,287,581")
        expect(panel.locator("a")).to_have_count(2)
        plan = download()
        assert plan[-1]["Plan USD"] == "10963439" and plan[-1]["FX check CAD"] == "15019911"
        assert not any(row["Used CAD"] or row["Plan CAD"] or row["Use through"] for row in plan)
        day.fill("2023-01-26")
        expect(save).to_be_disabled()
        expect(panel.locator("a,table,option")).to_have_count(0)
        expect(panel).not_to_contain_text("KWESST")
        day.fill("2023-01-27")
        selection.select_option("prior")
        first = download()
        assert len(first) == 14 and first[10]["Used CAD"] == "235345"
        assert first[11]["Plan less used CAD"] == "-195672"
        assert first[-1]["Plan less used CAD"] == "0" and not first[-1]["Filed unspent CAD"]
        day.fill("2024-12-30")
        repeated = download()
        assert len(repeated) == 14 and repeated[-1]["Filed unspent CAD"] == "0"
        assert repeated[-1]["Used CAD"] == "5703838" and repeated[-1]["Use through"] == "2022-09-30"
        selection.select_option("july")
        final, = download()
        assert final["Used CAD"] == "6300000" and final["Previous cumulative CAD"] == "900000"
        assert final["Additional use CAD"] == "5400000" and final["Net less used CAD"] == "0"
        day.fill("2024-12-27")
        early, = download()
        assert early["Used CAD"] == "900000" and early["Net less used CAD"] == "5400000"
        assert not early["Previous cumulative CAD"] and not early["Additional use CAD"]
        expect(panel.locator("a")).to_have_count(2)
        expect(panel).not_to_contain_text("2024-09-30")
        day.fill("2024-01-21")
        expect(save).to_be_disabled()
        expect(panel.locator("a,table")).to_have_count(0)
        expect(selection.locator("option")).to_have_count(2)
        day.fill("2024-01-22")
        expect(selection).to_have_value("july")
        expect(save).to_be_enabled()
        for bad in ("", "2026-12-26"):
            day.fill(bad)
            expect(save).to_be_disabled()
            expect(panel.locator("a,table,option")).to_have_count(0)
        day.fill("2026-12-25")
        expect(save).to_be_enabled()
        assert not outside and not errors, (outside, errors)
        print(width, "three SEC editions, six exports and date recovery passed", flush=True)
    finally:
        page.close()


def main():
    case = ResearchTests()
    case.setUp()
    try:
        folder = case.path / "site"
        folder.mkdir()
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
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
