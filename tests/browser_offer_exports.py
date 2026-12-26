"""Exercise the public SEC disclosure views without private imports or provider calls."""
import csv
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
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
    errors, outside, downloads = [], [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("download", lambda d: downloads.append(d.suggested_filename))
    page.set_default_timeout(15000)

    def intercept(route):
        if route.request.url.startswith(origin):
            return route.continue_()
        outside.append(route.request.url)
        route.abort()

    def export(button):
        with page.expect_download() as capture:
            button.click()
        with capture.value.path().open(encoding="utf-8-sig", newline="") as stream:
            rows = list(csv.DictReader(stream))
        assert rows and all(None not in row and row["Report before"] == "2026-12-25" for row in rows)
        assert all(not v.lstrip().startswith(("=", "@", "+", "-")) for row in rows for v in row.values())
        return rows

    page.route("**/*", intercept)
    try:
        page.goto(origin+"#identity")
        page.wait_for_function("window.yelskyReportReady === true", timeout=45000)
        parent = page.locator("#disclosure-pairs")
        parent.locator(":scope > summary").click()
        outside.clear()
        expect(parent.get_by_label("Disclosure JSON")).to_be_hidden()
        panel = parent.locator("#public-offer-receipts")
        panel.locator("summary").focus()
        page.keyboard.press("Enter")
        expect(panel).to_contain_text("No import required")
        pick = panel.get_by_label("Transaction", exact=True)
        start = panel.get_by_label("Filed from")
        cutoff = panel.get_by_label("Filed through")
        kind = panel.get_by_label("Event type")
        events = panel.get_by_role("button", name="Export SEC events")
        proceeds = panel.locator("button").filter(has_text="Export proceeds")
        expect(proceeds).to_be_hidden()
        pick.select_option("sigilon")
        region = panel.get_by_role("region", name="Selected SEC events")
        if width <= 390:
            region.focus()
            region.press("ArrowRight")
            page.wait_for_function("document.querySelector('#public-offer-receipts .tablewrap').scrollLeft > 0")
        first = export(events)
        assert len(first) == 5 and first[-1]["Role"] == "Target"
        assert first[0]["Filer CIK"] == "0000059478" and first[-1]["Filer CIK"] == "0001821323"
        assert first[0]["Purchaser"] == "Shenandoah Acquisition Corporation"
        assert first[0]["USD per share"] == "14.92" and first[0]["Maximum contingent USD per right"] == "111.64"
        assert first[-1]["SEC document"].endswith("/1821323/000119312523210739/d510415d8k.htm")
        cutoff.fill("2023-08-10")
        start.fill("2023-08-01")
        kind.select_option("Final result")
        final, = export(events)
        assert final["Shares tendered and not withdrawn"] == "1718493" and "expected" in final["Outcome as filed"]
        assert final["Filed from"] == "2023-08-01"
        expect(panel).not_to_contain_text("Merger completed")
        expect(panel.locator('a[href*="210739"]')).to_have_count(0)
        start.fill("")
        cutoff.fill("2023-07-12")
        expect(events).to_be_disabled()
        expect(panel.locator("a,table")).to_have_count(0)
        expect(panel).not_to_contain_text("Sigilon")
        cutoff.fill("2024-02-22")
        pick.select_option("sequans")
        amendment = export(events)
        assert len(amendment) == 2 and "November 10" in amendment[1]["Holder withdrawal"]
        assert not amendment[1]["Outcome as filed"]
        expect(panel).not_to_contain_text("terminating the tender offer")
        cutoff.fill("2024-02-23")
        ended = export(events)[-1]
        assert ended["Event date or month"] == "2024-02-22" and ended["Filed"] == "2024-02-23"

        pick.select_option("tenaya")
        prospectus = export(proceeds)
        assert [r["USD"] for r in prospectus] == ["49998002", "3000013", "46997989", "46500000"]
        expect(panel).to_contain_text("$46,997,989 before expenses")
        cutoff.fill("2024-03-18")
        start.fill("2024-03-18")
        kind.select_option("Receipt confirmed")
        receipt, = export(events)
        assert receipt["Event date or month"] == "2024-02-12"
        lines = export(proceeds)
        assert lines[-1]["USD"] == "0"
        assert lines[-2]["USD"] == "46500000" and lines[-2]["SEC documents"].count("https://") == 2
        assert lines[0]["Filed"] == "2024-02-08"
        start.fill("")
        pick.select_option("gvi")
        known = export(proceeds)
        assert [r["USD"] for r in known[-2:]] == ["15850000", "15650000"]
        cutoff.fill("2007-03-28")
        partial_uses = export(proceeds)
        assert partial_uses[-1]["USD"] == "1150000"
        assert next(r for r in partial_uses if r["Measure"] == "Revolving debt")["Reported use USD"] == ""
        expect(panel.locator('a[href*="015238"]')).to_have_count(0)
        start.fill("2007-03-29")
        expect(proceeds).to_be_disabled()
        expect(proceeds).to_be_hidden()
        expect(events).to_be_disabled()
        expect(panel.locator("a,table")).to_have_count(0)
        start.fill("")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+2")

        languages = parent.locator("#filed-language-review")
        languages.locator("summary").click()
        anchors = languages.get_by_role("button", name="Export filed anchors")
        date = languages.get_by_label("Exhibits filed through")
        date.fill("2017-10-29")
        expect(languages).to_contain_text("Effective date withheld")
        bit = export(anchors)
        assert len(bit) == 5 and bit[0]["Chinese opening date or year"] == "2006"
        assert not bit[0]["Effective under clause 5.1 if dates agree"]
        assert bit[0]["Party A Chinese"] == "北京易车互联信息技术有限公司"
        date.fill("2017-10-30")
        languages.get_by_label("Issuer and exhibit").select_option("0001571049-17-008361")
        languages.get_by_label("Clause", exact=True).select_option("§13 · Conflict")
        clause, = export(anchors)
        assert clause["English anchor"] == "the Chinese version shall govern"
        assert clause["Effective under clause 5.1 if dates agree"] == "2017-09-18"
        assert clause["Chinese link"] == languages.locator("a[lang=zh-Hans]").get_attribute("href")
        assert clause["English link"] == languages.locator("a[lang=en]").get_attribute("href")
        date.fill("2017-04-27")
        expect(anchors).to_be_disabled()
        expect(languages.locator("a,table")).to_have_count(0)
        date.fill("2017-04-28")
        count = len(downloads)
        page.evaluate("""() => {
            const copy=structuredClone(window.testDisclosures.offer_receipts);
            copy[0].reported_net += 1;
            window.testDisclosures.offer_receipts=copy;
            window.testDisclosures.filing_languages[0].anchors[0][1] = "2006年3月9日";
        }""")
        proceeds.click()
        anchors.click()
        expect(panel.locator("a,table")).to_have_count(0)
        expect(languages.locator("a,table")).to_have_count(0)
        expect(proceeds).to_be_disabled()
        expect(anchors).to_be_disabled()
        assert len(downloads) == count
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+2")
        assert not outside and not errors, (outside, errors)
        print(width, count, "SEC downloads, dates, scope and changed-source controls passed", flush=True)
    finally:
        page.close()


def main():
    case = ResearchTests()
    case.setUp()
    try:
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        folder = case.path / "site"
        folder.mkdir()
        index = folder / "index.html"
        build_report(case.db, index, "2026-12-25", external_data=True)
        # Test-only access to the closure's data for post-render corruption.
        html = index.read_text(encoding="utf-8")
        marker = "\nconst report={"
        assert html.count(marker) == 1
        index.write_text(html.replace(marker, "\nconst report=window.testDisclosures={", 1), encoding="utf-8")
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
