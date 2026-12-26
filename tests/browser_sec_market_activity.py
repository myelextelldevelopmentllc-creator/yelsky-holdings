"""Exercise published SEC samples without any outside requests or user files."""
import csv
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from shutil import which
import sys
from threading import Thread

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from research.report import build_report
from test_research import ResearchTests


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def check(browser, origin, width):
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    errors, external = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(15000)

    def intercept(route):
        if route.request.url.startswith(origin):
            return route.continue_()
        external.append(route.request.url)
        return route.abort()

    page.route("**/*", intercept)
    try:
        page.goto(origin + "2026-12-25/#desk")
        page.wait_for_function("window.yelskyReportReady === true")
        panel = page.locator("#market-activity")
        group = panel.locator("#sec-market-studies")
        panel.locator(":scope > summary").click()
        expect(group.locator("table")).to_have_count(0)
        external.clear()
        group.locator("summary").click()
        date = group.get_by_label("Evidence through")
        topic = group.get_by_label("Market topic")
        study = group.get_by_label("Evidence table")
        rows = group.locator("tbody tr")
        save = group.get_by_role("button", name="Export SEC table")

        def export():
            with page.expect_download() as pending:
                save.click()
            with pending.value.path().open(encoding="utf-8-sig", newline="") as handle:
                records = list(csv.DictReader(handle))
            assert len(records) == rows.count()
            assert all(r["Evidence through"] == date.input_value() for r in records)
            urls = group.locator("a").evaluate_all("list=>list.map(a=>a.href)")
            assert all(r["Original"] in urls and r["Eligible from"] <= r["Evidence through"] for r in records)
            assert all(not r["Filing evidence"] or r["Filing evidence"] in urls for r in records)
            return records

        expect(date).to_have_value("2026-12-25")
        expect(study).to_have_value("overnight")
        expect(rows).to_have_count(2)
        expect(group).to_contain_text("144.6")
        expect(group).to_contain_text("No live feed")
        expect(panel.get_by_label("Local aggregates")).to_be_hidden()
        expect(group.locator("input[type=file]")).to_have_count(0)
        region = group.get_by_role("region")
        region.focus()
        expect(region).to_be_focused()
        if width <= 390:
            expect(group.get_by_role("status")).to_contain_text("Scroll across")
            region.press("ArrowRight")
            page.wait_for_function("document.querySelector('#sec-market-studies [role=region]').scrollLeft>0")
        study.select_option("timing")
        expect(group).to_contain_text("21.2")
        study.select_option("breadth")
        expect(group).to_contain_text("8,335")
        date.fill("2026-09-09")
        expect(group.locator("a[href*=Overnight]")).to_have_count(0)
        expect(study.locator("option[value=overnight]")).to_have_count(0)
        study.select_option("venues")
        expect(group).to_contain_text("39.09")
        venue = export()
        assert abs(float(venue[1]["Calculated % of off-exchange shares"])-41900/1072) < 1e-12
        assert not venue[0]["Calculated % of off-exchange shares"]
        study.select_option("participants")
        expect(rows).to_have_count(4)
        expect(group).to_contain_text("84.81")
        study.select_option("orders")
        expect(group).to_contain_text("47.07%")
        expect(group).to_contain_text("76.72%")
        minimum = group.get_by_label("Minimum shares", exact=True)
        expect(minimum).to_have_count(0)
        topic.select_option("Block trading")
        expect(study).to_have_value("blockTrades")
        expect(minimum).to_have_value("10000")
        expect(group).to_contain_text("6,684 stocks")
        expect(rows.last).to_contain_text("2.53")
        expect(rows).to_have_count(3)
        expect(group).to_contain_text("excluded odd lots")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
        assert minimum.locator("option").evaluate_all("o=>o.map(i=>i.value)") == ["500", "1000", "5000", "10000"]
        minimum.focus()
        minimum.press("ArrowUp")
        expect(minimum).to_be_focused()
        expect(minimum).to_have_value("5000")
        expect(rows.last).to_contain_text("4.8")
        minimum.select_option("1000")
        expect(rows.last).to_contain_text("18.93")
        minimum.select_option("500")
        expect(rows.last).to_contain_text("Review rounding")
        trades = export()
        assert [r["Minimum shares"] for r in trades] == ["500"] * 3
        assert [r["Calculated % of trades"] for r in trades] == ["6.89", "7.97", "30.93"]
        assert [r["Study text %"] for r in trades] == ["", "7.97", "30.92"]
        assert all(r["Included size bands (shares)"].startswith("500–999") for r in trades)
        assert all(r["Original"].endswith("#page=16") for r in trades)
        study.select_option("tradeBands")
        expect(minimum).to_have_count(0)
        expect(rows).to_have_count(9)
        expect(rows.first).to_contain_text("71.21")
        study.select_option("nonOrders")
        expect(rows).to_have_count(10)
        expect(rows.last).to_contain_text("0.27")
        date.fill("2014-03-19")
        expect(study).to_have_value("atsBlocks")
        expect(group).to_contain_text("6,680 stocks")
        expect(group).not_to_contain_text("6,684")
        expect(group.locator("a[href*=otc-trading]")).to_have_count(0)
        expect(study.locator("option")).to_have_count(2)
        expect(group).to_contain_text("0.33")
        study.select_option("blockVenues")
        expect(group).to_contain_text("14 dark venues")
        expect(rows.first).to_contain_text("20.6")
        date.fill("2013-11-01")
        venues = export()
        assert all(r["Issued or filed"] == "2013-10" and r["Eligible from"] == "2013-11-01" for r in venues)
        date.fill("2013-10-31")
        expect(topic.locator("option[value='Block trading']")).to_have_count(0)
        expect(group.locator("a[href*=alternative-trading]")).to_have_count(0)
        date.fill("2014-03-20")
        topic.select_option("Block trading")
        expect(minimum).to_have_value("10000")
        date.fill("2014-03-19")
        expect(minimum).to_have_count(0)
        expect(study).to_have_value("atsBlocks")
        date.fill("2026-09-09")
        topic.select_option("OTC equities")
        expect(group).to_contain_text("9,998")
        expect(group).not_to_contain_text("BTAIQ")
        date.fill("2026-10-30")
        expect(study.locator("option[value=events]")).to_have_count(0)
        date.fill("2026-10-31")
        study.select_option("events")
        expect(rows).to_have_count(1)
        expect(group).not_to_contain_text("Liquidation")
        expect(group.locator("a[href*='139112']")).to_have_count(0)
        date.fill("2026-11-17")
        expect(rows).to_have_count(1)
        date.fill("2026-11-18")
        expect(rows).to_have_count(2)
        expect(group).to_contain_text("BX Liquidation")
        expect(group).not_to_contain_text("cancelled")
        date.fill("2026-12-18")
        prior = export()
        assert len(prior) == 2 and "139112" not in str(prior)
        date.fill("2026-12-19")
        expect(rows).to_have_count(3)
        latest = export()
        assert latest[0]["Issued or filed"] == "2026-12-18"
        assert latest[0]["Event date"] == "2026-12-17"
        assert latest[0]["Filing evidence"].endswith("0001104659-26-139112.txt")
        expect(rows.first).to_contain_text("cancelled")
        assert group.locator("a").evaluate_all(
            "links=>links.every(a=>a.hostname==='www.sec.gov' && a.target==='_blank' && a.rel==='noopener noreferrer')")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
        topic.select_option("Short interest and liquidity")
        expect(study).to_have_value("flow")
        expect(group).to_contain_text("37.6")
        date.fill("2026-12-16")
        expect(group.locator("a[href*='107135']")).to_have_count(0)
        expect(study).to_have_value("cover")
        expect(rows).to_have_count(4)
        expect(group).to_contain_text("7.91")
        expect(group).to_contain_text("same month")
        study.select_option("interest")
        expect(group).to_contain_text("Review rounding")
        interest = export()
        assert interest[1]["SEC change (pp)"] == "0.49"
        assert interest[1]["Calculated change (pp)"] == "0.5"
        study.select_option("volume")
        expect(group).to_contain_text("35.75")
        date.fill("2007-02-11")
        expect(group.locator("a,table")).to_have_count(0)
        expect(save).to_be_disabled()
        date.fill("2026-12-26")
        expect(group.locator("a,table")).to_have_count(0)
        expect(save).to_be_disabled()
        date.fill("2026-12-25")
        expect(save).to_be_enabled()
        assert not external, external
        if width in (390, 1440):
            panel.get_by_text("Optional private aggregates", exact=True).click()
            fixture = dict(kind="short", source="Synthetic", id="Example", universe="Local only",
                           start="2026-01-05", end="2026-01-05", published="2026-01-06", known="2026-01-06",
                           calendar="Fixture", sessions=1, basis="Raw", comparable=True, interest=100,
                           volumes=[{"date": "2026-01-05", "shares": 40}])
            panel.get_by_label("Local aggregates").set_input_files(
                {"name": "local.json", "mimeType": "application/json", "buffer": json.dumps([fixture]).encode()})
            expect(panel).to_contain_text("Comparable per input")
            expect(group).not_to_contain_text("Local only")
            assert "Local only" not in str(export())
            panel.get_by_text("Clear activity", exact=True).click()
            expect(panel).not_to_contain_text("Local only")
            expect(group).to_contain_text("144.6")
            page.goto(origin + "2026-11-17/#desk")
            page.wait_for_function("window.yelskyReportReady === true")
            panel.locator(":scope > summary").click()
            group.locator("summary").click()
            topic.select_option("OTC equities")
            expect(rows).to_have_count(1)
            expect(group).not_to_contain_text("BX Liquidation")
            expect(group.locator("a[href*='129119'], a[href*='139112']")).to_have_count(0)
        assert not errors, errors
        assert not external, external
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
        print(width, "SEC markets, timing, sources, downloads and isolation passed", flush=True)
    finally:
        page.close()


def main():
    case = ResearchTests()
    case.setUp()
    try:
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = case.path / "site"
        for day in ("2026-12-25", "2026-11-17"):
            folder = root / day
            folder.mkdir(parents=True)
            build_report(case.db, folder / "index.html", day, external_data=True)
        with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(root))) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                with sync_playwright() as pw:
                    browser = pw.chromium.launch(executable_path=which("chromium") or pw.chromium.executable_path)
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
