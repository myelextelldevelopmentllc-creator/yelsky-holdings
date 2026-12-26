"""Exercise the built-in SEC receipts on a loopback report with no external requests."""
import csv
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1" or urlsplit(url).scheme != "http":
    raise SystemExit("Use a loopback HTTP report.")
original, amendment = "0000019612-20-000191", "0000019612-20-000193"


def exported(page, panel):
    before = panel.get_by_label("Action filings before").input_value()
    with page.expect_download() as event:
        panel.get_by_role("button", name="Export action receipts").click()
    download = event.value
    assert download.suggested_filename == "action-receipts-before-"+before+".csv"
    with download.path().open(encoding="utf-8-sig", newline="") as handle:
        rows = list(csv.DictReader(handle))
    displayed = panel.locator("tbody tr").evaluate_all("""rows=>rows.map(row=>({
      text:row.innerText, links:Array.from(row.querySelectorAll("a"),a=>a.href)
    }))""")
    assert len(rows) == len(displayed) > 0
    for row, visible in zip(rows, displayed):
        assert row["filed"] < row["filed_before"] == before
        for key in ("ticker", "cik", "accession", "filed", "evidence", "edition", "currency", "amount_per_share",
                    "alternate_currency", "alternate_amount", "record_date", "ex_date", "scheduled_payment_date",
                    "effective_date", "expected_trading_date", "prior_accession"):
            assert row[key] in visible["text"], (row["action_id"], key)
        links = {row[key] for key in ("index_url", "primary_url", "exhibit_url", "prior_index", "original_index")}
        assert links - {""} == set(visible["links"])
    return rows


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"),
                                 args=["--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1"])
    for width in (390, 768, 1280, 1440, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(20000)
        errors, sent = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url+"#models", wait_until="domcontentloaded")
        page.get_by_role("button", name="Open model", exact=True).first.click(timeout=45000)
        page.get_by_role("tab", name="Three-statement model", exact=True).click()
        panel = page.locator("#action-review")
        panel.locator("summary").click()
        expect(panel.locator('input[type="file"]')).to_have_count(0)
        page.on("request", lambda request: sent.append(request.url))
        before = panel.get_by_label("Action filings before")
        cutoff = before.input_value()
        query = panel.get_by_label("Review issuer")
        focus = panel.get_by_label("Evidence filter")
        history = panel.get_by_label("Show earlier filings")
        kind = panel.get_by_label("Action type")
        status = panel.get_by_role("status")
        export = panel.get_by_role("button", name="Export action receipts")
        panel.get_by_role("button", name="Splits and dividends", exact=True).click()
        expect(status).to_contain_text("16 actions · 16 filing records")
        assert len(exported(page, panel)) == 16
        history.check()
        expect(status).to_contain_text("16 actions · 22 filing records")
        assert len(exported(page, panel)) == 22
        assert panel.locator("a").evaluate_all("""links=>links.length>0 && links.every(a=>
          a.href.startsWith('https://www.sec.gov/Archives/edgar/data/') &&
          a.target==='_blank' && a.rel==='noopener noreferrer')""")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert panel.locator("time").evaluate_all("ts=>ts.length>0 && ts.every(t=>t.getClientRects().length===1)")
        query.fill("19612")
        before.fill("2020-10-28")
        issued = exported(page, panel)
        assert [r["ticker"] for r in issued] == ["TCF", "TCFCP"]
        assert all(r["accession"] == original and r["record_date"] == "2020-11-16" for r in issued)
        html = panel.inner_html()
        for future in (amendment, amendment.replace("-", ""), "2020-11-13", "Record date corrected", "Earlier filing"):
            assert future not in html
        before.fill("2020-10-29")
        query.fill("TCFCP")
        revised = exported(page, panel)
        assert [r["accession"] for r in revised] == [amendment, original]
        assert [r["record_date"] for r in revised] == ["2020-11-13", "2020-11-16"]
        assert all(r["amount_per_share"] == "0.35625" and r["basis"] == "Depositary share" for r in revised)
        history.uncheck()
        expect(panel.locator("tbody tr")).to_have_count(1)
        before.fill("2020-10-26")
        expect(panel.locator("a, table")).to_have_count(0)
        expect(export).to_have_count(0)
        before.fill("2099-01-01")
        expect(status).to_contain_text("valid filing cutoff")
        expect(export).to_have_count(0)
        before.fill(cutoff)
        query.fill("aqn.pr.a")
        expect(panel).to_contain_text("CAD 0.41100")
        expect(panel).not_to_contain_text("0.42831")
        query.fill("NVDA")
        kind.select_option("Forward split")
        expect(panel).to_contain_text("10 new for 1 old")
        expect(panel).to_contain_text("Distribution confirmed")
        before.fill("2024-06-07")
        expect(panel).to_contain_text("Expected effective")
        expect(panel).not_to_contain_text("Distribution confirmed")
        assert "0001045810-24-000144" not in panel.inner_html()
        kind.select_option("Reverse split")
        expect(export).to_have_count(0)
        query.fill("GE")
        expect(panel).to_contain_text("1 new for 8 old")
        panel.get_by_text("Reset review", exact=True).click()
        expect(before).to_have_value(cutoff)
        expect(focus).to_have_value("all")
        expect(query).to_have_value("")
        expect(export).to_have_count(0)
        expect(kind).not_to_be_visible()
        if width == 1440:
            focus.select_option("receipts")
            query.fill("TCF")
            page.locator("#shell-inspect").click()
            clock = page.locator("#shell-filing-clock")
            clock.locator("summary").click()
            clock.locator("input").fill("2020-10-27")
            clock.get_by_text("Link dates", exact=True).click()
            expect(before).to_have_value("2020-10-28")
            expect(before).not_to_be_editable()
            expect(panel).to_contain_text("2020-11-16")
            assert amendment not in panel.inner_html()
            panel.get_by_text("Reset review", exact=True).click()
            expect(before).to_have_value("2020-10-28")
            focus.select_option("receipts")
            assert len(exported(page, panel)) == 2
            clock.get_by_text("Unlink and restore", exact=True).click()
            expect(before).to_have_value(cutoff)
            expect(before).to_be_editable()
            expect(panel).to_contain_text(amendment)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        assert not sent, sent
        print(width, "SEC action dates, links, class filters, export and isolation passed", flush=True)
        page.close()
    browser.close()
