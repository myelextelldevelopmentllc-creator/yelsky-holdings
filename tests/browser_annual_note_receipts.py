"""Offline annual note controls. Optional second URL serves the unchanged Dec 25 data."""
import csv
import io
import json
import shutil
import sys
import tempfile
from datetime import date, timedelta
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from research.database import connect, import_companyfacts, import_submissions
from research.filing_notes import COMPENSATION, MATURITIES, published_tables
from research.report import build_report
from test_pipeline import meta


DAY = "2026-12-25"
MSFT, AAPL = "0000789019", "0000320193"
END_DATES = {
    MSFT: ["2026-06-30", "2025-06-30", "2024-06-30", "2023-06-30"],
    AAPL: ["2026-09-26", "2025-09-27", "2024-09-28", "2023-09-30"],
}
WIDTHS = (320, 390, 1280, 1440, 1920, 2560, 3440)


def following(day):
    return (date.fromisoformat(day) + timedelta(days=1)).isoformat()


def publish(folder):
    """Exercise the actual publisher with controlled rows from the two original reports."""
    db = connect(":memory:")
    try:
        db.execute("INSERT INTO listing_snapshots VALUES(?,?,?,?,?,?,?)",
                   ("notes", DAY, "report", "notes", "controls", "", ""))
        for record in published_tables(DAY):
            cik = record["cik"]
            ticker = "MSFT" if cik == MSFT else "AAPL"
            issuer = {"cik": cik, "name": ticker, "sic": "7372" if cik == MSFT else "3571"}
            import_submissions(db, issuer, meta(issuer, "fixture:annual-note-issuer"))
            db.execute("INSERT INTO listing_observations VALUES(?,?,?,?,?,?,?,?,?,?)",
                       ("notes", ticker, "N", ticker, "N", "N", "sec_issuer", "test", cik, "test"))
            ends = END_DATES[cik]
            tags = {}

            def add(tag, amount, end, start=None):
                fact = dict(accn=record["accession"], form="10-K", filed=record["filed"],
                            val=amount * 1_000_000, end=end)
                if start:
                    fact["start"] = start
                tags.setdefault(tag, {"units": {"USD": []}})["units"]["USD"].append(fact)

            for i, sales in enumerate(record["sales"]):
                start = following(ends[i + 1])
                add("RevenueFromContractWithCustomerExcludingAssessedTax", sales, ends[i], start)
                add(COMPENSATION, record["compensation"]["expense"][i], ends[i], start)
            for tag, amount in zip(MATURITIES, record["debt"]["principal"], strict=True):
                add(tag, amount, ends[0])
            facts = {"cik": cik, "facts": {"us-gaap": tags}}
            import_companyfacts(db, facts, meta(facts, "fixture:annual-note-observations"))
        build_report(db, folder / "index.html", DAY, external_data=True)
    finally:
        db.close()
    # Only the local control carries a second issuer's contradictory date.
    html = (folder / "index.html").read_text()
    line = next(x for x in html.splitlines() if x.startswith("const report="))
    report = json.loads(line.partition("=")[2].rstrip(";"))
    tables = report["annual_disclosures"]
    for original in list(tables):
        tables.append(dict(original, cik="0000000031", filed="2026-12-26"))
    payload = json.dumps(report, ensure_ascii=True).replace("<", r"\u003c")
    (folder / "conflict.html").write_text(html.replace(line, "const report=" + payload + ";", 1))
    for record in published_tables(DAY):
        packet = json.loads((folder / "index-financials" / (record["cik"] + ".json")).read_text())
        notes = packet["annual_notes"]
        assert len(notes) == 3
        assert [n["expense"] for n in notes] == [x * 1_000_000 for x in record["compensation"]["expense"]]
        assert notes[0]["principal"] == [x * 1_000_000 for x in record["debt"]["principal"]]


def check(browser, origin, width, archive=False, conflict=False):
    if urlsplit(origin).hostname != "127.0.0.1" or urlsplit(origin).scheme != "http" or not origin.endswith("/"):
        raise ValueError("Supply a loopback URL")
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    page.set_default_timeout(30000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("filechooser", lambda _: errors.append("unexpected file chooser"))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())

    def changed(route):
        # Synthetic editions. Keep one independent, sparse 10-K/A. The other two
        # conflict on filing day or form. Nothing is written to the site.
        response = route.fetch(max_redirects=0)
        packet = response.json()
        original = packet["annual_notes"][0]
        spare = dict(original, accession="0000000031-26-000001", form="10-K/A", filed="2026-08-03",
                     expense=0, principal=[0, None, None, None, None, None])
        dated = dict(spare, accession="0000000031-26-000002", filed="2026-08-04")
        form = dict(spare, accession="0000000031-26-000003", filed="2026-08-05")
        packet["annual_notes"].extend([dated, form, spare, dict(dated, filed=DAY), dict(form, form="10-K")])
        route.fulfill(response=response, json=packet)

    if not archive:
        page.route(origin + "index-financials/" + MSFT + ".json", changed)
    try:
        page.goto(origin + ("conflict.html" if conflict else "") + "#models", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady === true", timeout=90000)
        desk = page.locator("#public-filing-desk")
        before = desk.get_by_label("Filed before")
        panel = desk.locator("#annual-filing-notes")
        choose = panel.get_by_label("Annual note view")
        export = panel.get_by_role("button", name="Download debt and compensation CSV")

        def download(cik, cutoff):
            with page.expect_download() as capture:
                export.click()
            item = capture.value
            assert item.suggested_filename == f"sec-annual-notes-{cik}-before-{cutoff}.csv"
            rows = list(csv.DictReader(io.StringIO(item.path().read_text(encoding="utf-8-sig"))))
            assert rows and all(r["Issuer CIK"] == cik and r["Report as of"] == DAY and
                                r["Filed before"] == cutoff and r["Filed"] < cutoff for r in rows)
            assert all(r["Filing index"].startswith(f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/")
                       for r in rows)
            return rows

        for ticker, cik in [("MSFT", MSFT), ("AAPL", AAPL)]:
            page.get_by_role("searchbox", name="Find company for financial model").fill(ticker)
            page.get_by_role("button", name="Open model", exact=True).first.click()
            page.get_by_role("tab", name="Extended research").click()
            expect(desk).to_contain_text(ticker + " · SEC snapshot")
            if archive:
                expect(panel).to_have_count(0)
                expect(export).to_have_count(0)
                continue
            ms = cik == MSFT
            record = next(d for d in published_tables(DAY) if d["cik"] == cik)
            before.fill(record["filed"])
            expect(panel).to_have_count(0)
            first = following(record["filed"])
            before.fill(first)
            if conflict:
                expect(panel).to_have_count(0)
                expect(export).to_have_count(0)
                if ms:
                    before.fill("2026-08-06")
                    panel.locator("summary").click()
                    rows = download(cik, "2026-08-06")
                    assert {r["Accession"] for r in rows} == {"0000000031-26-000001"}
                continue
            panel.locator("summary").click()
            choose.select_option("Stock compensation")
            expect(panel).to_contain_text("16:08:01" if ms else "08:05:15")
            expect(panel).to_contain_text("million shares" if ms else "thousand RSUs")
            expect(panel).to_contain_text("409.94" if ms else "227.67")
            expect(panel).to_contain_text("2,089" if ms else "-3,917")
            expect(panel).to_contain_text("10,316" if ms else "9,872")
            expect(panel).to_contain_text("24.8 billion" if ms else "24.1 billion")
            path = f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{record['accession'].replace('-', '')}/"
            expect(panel.locator("a").first).to_have_attribute("href", path + record["document"])
            choose.select_option("Debt maturities")
            expect(panel).to_contain_text("46,136" if ms else "78,678")
            expect(panel).to_contain_text("40,294" if ms else "78,114")
            expect(panel).to_contain_text("USD 23 million" if ms else "USD 85 million")
            expect(panel.locator("tr").filter(has_text="FY 2028").locator("td").nth(1)).to_have_text(
                "0" if ms else "9,300")
            choose.select_option("Principal by filing")
            expect(panel).to_contain_text("6 / 6")
            expect(panel).to_contain_text("46,136,000,000" if ms else "78,678,000,000")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            rows = download(cik, first)
            assert all(r["Accession"] == record["accession"] for r in rows)
            benefit = next(r for r in rows if r["Measure"] == "Income tax benefit")
            assert benefit["Value"] == ("2089" if ms else "-3917")
            if ms:
                before.fill("2026-08-06")
                panel.locator("summary").click()
                choose.select_option("Stock compensation by filing")
                expect(panel).to_contain_text("Amounts differ")
                expect(panel).to_contain_text("12,405,000,000")
                choose.select_option("Principal by filing")
                sparse = panel.locator("tr").filter(has_text="10-K/A")
                expect(sparse).to_have_count(1)
                expect(sparse).to_contain_text("1 / 6")
                expect(sparse.locator("td").nth(10)).to_have_text("—")
                rows = download(cik, "2026-08-06")
                assert {r["Accession"] for r in rows} == {record["accession"], "0000000031-26-000001"}
                assert len([r for r in rows if r["Basis or terms"] == "Missing"]) == 5
                before.fill("2026-07-29")
                expect(panel).to_have_count(0)
        assert not errors, errors
        print(width, "no inferred annual tables" if archive else
              "isolated disputed original and retained amendment" if conflict else
              "published notes, amendments and CSV passed", flush=True)
    finally:
        page.close()


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        publish(folder)
        handler = partial(Quiet, directory=str(folder))
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                with sync_playwright() as pw:
                    chrome = pw.chromium.launch(executable_path=shutil.which("chromium") or pw.chromium.executable_path)
                    for target in WIDTHS:
                        check(chrome, f"http://127.0.0.1:{server.server_port}/", target)
                        if target in (320, 1440):
                            check(chrome, f"http://127.0.0.1:{server.server_port}/", target, conflict=True)
                        if len(sys.argv) > 1:
                            check(chrome, sys.argv[1].rstrip("/") + "/", target, archive=True)
                    chrome.close()
            finally:
                server.shutdown()
                thread.join()
