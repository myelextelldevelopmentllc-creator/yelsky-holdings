"""Exercise the corporate event register in loopback reports without provider calls."""
import csv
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
    page.set_default_timeout(15000)
    outside, errors, downloads = [], [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("download", lambda d: downloads.append(d.suggested_filename))

    def intercept(route):
        if route.request.url.startswith(origin):
            return route.continue_()
        outside.append(route.request.url)
        route.abort()

    def capture(button, count):
        with page.expect_download() as result:
            button.click()
        with result.value.path().open(encoding="utf-8-sig", newline="") as stream:
            rows = list(csv.DictReader(stream))
        assert len(rows) == count and all(None not in r for r in rows)
        assert all(r["report_before"] == before and r["public_through"] == cutoff.input_value() for r in rows)
        assert all(not v.lstrip().startswith(("=", "@", "+", "-")) for r in rows for v in r.values())
        if button == export:
            shown = panel.locator("tbody tr").evaluate_all("""nodes => nodes.map(row => ({
                links: Array.from(row.querySelectorAll('a'), a => a.href),
                text: row.innerText
            }))""")
            assert len(shown) == len(rows)
            for r, line in zip(rows, shown):
                assert r["published"] < before and r["published"] <= r["public_through"]
                assert set(line["links"]) == {r["source"], r["index"], r["date_source"]}
                for key in ("description", "status", "cik", "issuer", "accession", "filer_cik"):
                    assert r[key] in line["text"], (key, line)
        return rows

    page.route("**/*", intercept)
    try:
        page.goto(origin + "#models", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady === true", timeout=45000)
        page.get_by_role("button", name="Open model", exact=True).first.click()
        page.get_by_role("tab", name="Three-statement model", exact=True).click()
        panel = page.locator("#disclosure-lifecycle")
        outside.clear()
        panel.locator("summary").focus()
        page.keyboard.press("Enter")
        expect(panel).to_contain_text("No import required")
        expect(panel.locator('input[type="file"]')).to_have_count(0)
        expect(page.locator("#action-review")).not_to_have_attribute("open", "")
        cutoff = panel.get_by_label("Public through")
        query = panel.get_by_label("Issuer history")
        kind = panel.get_by_label("Event type")
        order = panel.get_by_label("Order by")
        export = panel.get_by_role("button", name="Export events")
        directory = panel.get_by_role("button", name="Export directory checks")
        region = panel.get_by_role("region", name="Corporate event evidence")
        before = cutoff.input_value()
        assert before == cutoff.get_attribute("max") and before in {"2026-12-19", "2026-12-25"}
        latest = before == "2026-12-25"
        count = 52 if latest else 44
        expect(panel.get_by_role("status")).to_contain_text(f"{count} events")
        expect(region.locator("tbody tr")).to_have_count(count)
        assert region.evaluate("r => r.getAttribute('tabindex') === '0'")
        assert panel.locator("a").evaluate_all("""links => links.every(link =>
            link.rel === 'noopener noreferrer' && link.target === '_blank' &&
            link.href.startsWith('https://www.sec.gov/Archives/edgar/data/'))""")
        if width <= 390:
            region.focus()
            page.keyboard.press("ArrowRight")
            page.wait_for_function("document.querySelector('#disclosure-lifecycle [role=region]').scrollLeft > 0")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        events = capture(export, count)
        assert len({r["accession"] for r in events}) == (29 if latest else 26)
        assert len({r["source"] for r in events}) == (30 if latest else 27)

        query.fill("000149315226051840")
        cutoff.fill("2026-11-12")
        expect(export).to_be_disabled()
        cutoff.fill("2026-11-13")
        kind.select_option("Delisting")
        delist, = capture(export, 1)
        assert (delist["event_date"], delist["venue"], delist["published"]) == (
            "2026-10-12", "NYSE American", "2026-11-13")
        kind.select_option("Venue")
        quoted, pending = capture(export, 2)
        assert not quoted["event_date"] and quoted["venue"] == "OTC Pink"
        assert pending["venue"] == "OTCID Basic Market" and "pending" in pending["status"]
        query.fill("LESLQ")
        expect(export).to_be_disabled()
        cutoff.fill(before)
        otc, = capture(export, 1)
        assert (otc["symbol"], otc["venue"], otc["event_date"]) == ("LESLQ", "Pink Limited Market", "2026-10-06")
        kind.select_option("Suspension")
        halt, = capture(export, 1)
        assert halt["symbol"] == "LESL" and halt["event_date"] == otc["event_date"]
        kind.select_option("Delisting")
        planned, = capture(export, 1)
        assert planned["status"] == "Prospective at disclosure" and not planned["event_date"]
        kind.select_option("Registration")
        query.fill("RPID")
        if latest:
            certified, = capture(export, 1)
            assert not certified["accepted"] and not certified["filed"] and not certified["symbol"]
            assert certified["published"] == "2026-12-21" and certified["form"] == "15-12G"
            cutoff.fill("2026-12-20")
        expect(export).to_be_disabled()
        kind.select_option("")
        cutoff.fill(before)
        query.fill("1782303")
        if latest:
            expect(panel).to_contain_text("BOLD · Serapha Bio, Inc.")
            actual = capture(export, 14)
            assert actual[-1]["event_date"] == "2026-12-22"
            assert actual[-1]["accepted"] == "2026-12-22 17:17:24"
            assert actual[-1]["symbol"] == "AATD"
            assert [r["symbol"] for r in capture(directory, 2)] == ["BOLD", "BOLD"]
            cutoff.fill("2026-12-21")
            expect(panel).to_contain_text("Cover observation")
            expect(panel).not_to_contain_text("Trading confirmed")
        cutoff.fill("2026-12-19")
        old = capture(export, 7)
        assert old[-1]["status"] == "Trading outlook issued" and "AATD" in old[-1]["description"]
        assert old[-2]["event_date"] == "2026-12-04" and "1-for-30" in old[-2]["description"]
        assert all(r["symbol"] == "BOLD" for r in old)
        expect(panel).not_to_contain_text("0.2892")
        query.fill("AATD")
        expect(export).to_be_disabled()
        expect(panel.locator("a")).to_have_count(0)
        cutoff.fill(before)
        query.fill("RPID")
        checks = capture(directory, 2 if latest else 1)
        assert checks[0]["symbol"] == "RPID" and checks[0]["artifact"] == "17322828925"
        if latest:
            assert checks[-1]["status"] == "Absent from report" and not checks[-1]["symbol"]
        kind.select_option("Form 25")
        request, notice = capture(export, 2)
        assert request["form"] == "8-K" and request["filed"] == "2026-12-09"
        assert notice["cik"] == "0001380106" and notice["filer_cik"] == "0001354457"
        assert notice["document"] == "primary_doc.xml" and not notice["symbol"]
        exchange_path = "https://www.sec.gov/Archives/edgar/data/1354457/000135445726001155/"
        assert notice["source"] == exchange_path + "primary_doc.xml"
        assert notice["index"] == exchange_path + "0001354457-26-001155-index.htm"
        assert notice["date_source"] == "https://www.sec.gov/Archives/edgar/data/1380106/"
        assert not notice["filed"] and not notice["accepted"]
        cutoff.fill("2026-12-08")
        expect(export).to_be_disabled()
        expect(directory).to_be_disabled()
        expect(region).to_have_count(0)
        cutoff.fill("2026-12-09")
        kind.select_option("Suspension")
        expect(panel).to_contain_text("Expected")
        query.fill("BTAIQ")
        expect(panel).to_contain_text("Issuer confirmed")
        expect(directory).to_be_disabled()
        query.fill("SPRBD")
        kind.select_option("")
        order.select_option("Event day")
        ordered = capture(export, 8)
        days = [r["event_date"] for r in ordered]
        assert days == sorted(days) and "2025-09-15" in days
        query.fill("Inland")
        kind.select_option("Distribution")
        cutoff.fill("2020-05-26")
        expect(panel).not_to_contain_text("Rescinded")
        cutoff.fill("2020-05-27")
        expect(panel).to_contain_text("Rescinded")
        cutoff.fill(before)
        expect(panel).to_contain_text("$8.173 million")
        rows = capture(export, 6)
        assert not rows[-1]["event_date"] and "2019" in rows[-1]["description"]

        # Recheck on download even if the browser changes a date without an input event.
        previous = len(downloads)
        cutoff.evaluate("e => e.value = '2026-12-26'")
        export.click()
        expect(export).to_be_disabled()
        expect(directory).to_be_disabled()
        expect(panel.locator("a")).to_have_count(0)
        assert len(downloads) == previous
        panel.get_by_role("button", name="Reset history").click()
        expect(region.locator("tbody tr")).to_have_count(count)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors and not outside, (errors, outside)
        print(before, width, count, "events and", len(downloads), "downloads passed", flush=True)
    finally:
        page.close()


def main():
    case = ResearchTests()
    case.setUp()
    try:
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        folder = case.path / "site"
        folder.mkdir()
        for day in ("2026-12-19", "2026-12-25"):
            edition = folder / day
            edition.mkdir()
            build_report(case.db, edition / "index.html", day, external_data=True)
        with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(folder))) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                with sync_playwright() as pw:
                    browser = pw.chromium.launch(executable_path=shutil.which("chromium") or pw.chromium.executable_path)
                    root = f"http://127.0.0.1:{server.server_port}/"
                    check(browser, root + "2026-12-19/", 390)
                    for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
                        check(browser, root + "2026-12-25/", width)
                    browser.close()
            finally:
                server.shutdown()
                thread.join()
    finally:
        case.tearDown()


if __name__ == "__main__":
    main()
