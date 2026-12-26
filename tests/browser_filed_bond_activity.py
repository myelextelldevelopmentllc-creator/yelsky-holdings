"""Local SEC research checks. Pass a loopback December 25 report for an archive replay."""
import csv
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from shutil import which
import sys
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check(browser, origin, width):
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    errors, requests, downloads = [], [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("download", lambda d: downloads.append(d.suggested_filename))
    page.set_default_timeout(45000)

    def intercept(route):
        if route.request.url.startswith(origin):
            return route.continue_()
        requests.append(route.request.url)
        route.abort()

    page.route("**/*", intercept)
    try:
        page.goto(origin + "#desk", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady === true")
        panel = page.locator("#market-activity")
        panel.locator(":scope > summary").click()
        group = panel.locator("#published-bond-activity")
        expect(group.locator("select,table")).to_have_count(0)
        requests.clear()
        group.locator("summary").focus()
        page.keyboard.press("Enter")
        expect(group).to_contain_text("No live feed")
        expect(group.locator("input[type=file]")).to_have_count(0)
        expect(panel.get_by_label("Local aggregates")).to_be_hidden()
        date = group.get_by_label("Publication through")
        product = group.get_by_label("Bond market")
        view = group.get_by_label("Activity view")
        grade = group.get_by_label("Credit quality")
        year = group.get_by_label("Trade year")
        table = group.get_by_role("region")
        save = group.get_by_role("button", name="Export bond activity")
        expect(date).to_have_value("2026-12-25")
        expect(product).to_have_value("Registered corporate")
        expect(grade).to_have_value("Investment grade")
        expect(year).to_be_hidden()
        expect(table.locator("tbody tr")).to_have_count(7)
        if width <= 390:
            table.focus()
            table.press("ArrowRight")
            page.wait_for_function("document.querySelector('#published-bond-activity .tablewrap').scrollLeft > 0")

        def export():
            with page.expect_download() as capture:
                save.click()
            with capture.value.path().open(encoding="utf-8-sig", newline="") as stream:
                rows = list(csv.DictReader(stream))
            assert rows and len(rows) == table.locator("tbody tr").count()
            links = group.locator("a").evaluate_all("xs=>xs.map(a=>a.href)")
            headings = table.locator("th").all_text_contents()
            cells = table.locator("tbody tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))")
            for row, displayed in zip(rows, cells):
                assert row["Product"] == product.input_value() and row["View"] == view.input_value()
                assert row["Credit quality"] == grade.input_value()
                assert row["Published"] <= row["Publication through"] == date.input_value()
                assert row["Report date"] == "2026-12-25"
                assert row["Original"] in links and row["Publication evidence"] in links
                assert not row["Order evidence"] or row["Order evidence"] in links
                for name, value in zip(headings, displayed):
                    if value == "—":
                        assert row[name] == ""
                    elif value != row[name]:
                        assert float(value.replace(",", "").rstrip("%")) == float(row[name]), (name, value)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
            return rows

        first = export()
        assert first[0]["Year"] == "2024" and first[-1]["Year"] == "2018"
        assert first[0]["Capped par %"] == "47.8" and first[0]["Capped trades %"] == "1.4"
        assert first[-1]["Par change USD bn"] == "" and first[0]["Document dated"] == "2026-09-23"
        expect(group).to_contain_text("exceed the combined par total")
        view.select_option("Trade size mix")
        expect(year).to_have_value("2024")
        year.select_option("2018")
        bands = export()
        assert bands[2]["Disclosure"] == "At or below cap" and bands[3]["Disclosure"] == "Above cap"
        assert bands[3]["Par share %"] == "22.3"
        grade.select_option("Both grades")
        assert export()[2]["Disclosure"] == "Depends on grade"
        grade.select_option("Non-investment grade")
        product.select_option("Rule 144A corporate")
        year.select_option("2024")
        assert export()[2]["Disclosure"] == "Above cap"
        view.select_option("Annual activity")
        expect(year).to_be_hidden()
        assert export()[0]["Capped trades %"] == "31.7"
        view.select_option("Customer and dealer activity")
        grade.select_option("Both grades")
        sides = export()
        assert [r["Trades"] for r in sides] == ["1486233", "3729104", "3946685"]
        assert all(r["All trades in panel"] == "9162022" for r in sides)
        view.select_option("Capping by issue size")
        expect(grade.locator("option")).to_have_count(2)
        grade.select_option("Investment grade")
        issues = export()
        assert issues[0]["Coverage"] == "2018–2023" and issues[-1]["Median capped par %"] == "57.3"
        date.fill("2026-09-23")
        expect(product).to_have_value("Agency CRTs")
        expect(grade).to_be_hidden()
        expect(group.locator("a[href*='dera-'],a[href*='staff-papers']")).to_have_count(0)
        expect(group).not_to_contain_text("Rule 144A")
        crt = export()
        assert crt[0]["Capped value %"] == crt[2]["Capped value %"] == ""
        assert crt[1]["Capped value %"] == "98.4" and "34-84374" in crt[1]["Order evidence"]
        view.select_option("One report per trade")
        date.fill("2018-10-11")
        expect(group).not_to_contain_text("34-84374")
        single = export()
        assert single[0]["Trades"] == "11341" and "34-84374" not in str(single)
        date.fill("2018-10-12")
        expect(group.locator("a[href*='34-84374']")).to_have_count(1)
        date.fill("2018-08-23")
        expect(save).to_be_enabled()
        for invalid in ("2018-08-22", "", "2026-12-26"):
            date.fill(invalid)
            expect(save).to_be_disabled()
            expect(group.locator("a,table,option")).to_have_count(0)
        date.fill("2026-09-24")
        expect(product).to_have_value("Registered corporate")
        expect(group).to_contain_text("published 2026-09-24")
        if width in (390, 1440):
            panel.get_by_text("Optional private aggregates", exact=True).click()
            local = dict(kind="debt", source="Local synthetic", id="local1", universe="Private sample",
                         end="2026-01-01", published="2026-01-02", known="2026-01-02", product="Corporate",
                         category="144A", issues=2, volume=40, unit="USD", sentiment="Test only")
            panel.get_by_label("Local aggregates").set_input_files(
                {"name": "private.json", "mimeType": "application/json", "buffer": json.dumps([local]).encode()})
            expect(panel).to_contain_text("Private sample")
            expect(group).not_to_contain_text("Private sample")
            assert "Private sample" not in str(export())
            panel.get_by_text("Clear activity", exact=True).click()
            expect(panel).not_to_contain_text("Private sample")
            expect(group).to_contain_text("published 2026-09-24")
        assert not requests and not errors, (requests, errors)
        assert len(downloads) == (10 if width in (390, 1440) else 9)
        print(width, len(downloads), "bond exports, date gates, source parity and layout passed", flush=True)
    finally:
        page.close()


def run(origin):
    if urlsplit(origin).hostname != "127.0.0.1" or not origin.startswith("http://127.0.0.1:"):
        raise SystemExit("Use a loopback report")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which("chromium") or pw.chromium.executable_path)
        for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
            check(browser, origin.rstrip("/") + "/", width)
        browser.close()


def main():
    if len(sys.argv) > 1:
        return run(sys.argv[1])
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from research.report import build_report
    from test_research import ResearchTests

    class Quiet(SimpleHTTPRequestHandler):
        def log_message(self, *_args):
            pass

    case = ResearchTests()
    case.setUp()
    try:
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = case.path / "site"
        root.mkdir()
        build_report(case.db, root / "index.html", "2026-12-25", external_data=True)
        with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(root))) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                run(f"http://127.0.0.1:{server.server_port}/")
            finally:
                server.shutdown()
                thread.join()
    finally:
        case.tearDown()


if __name__ == "__main__":
    main()
