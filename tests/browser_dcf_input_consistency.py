"""Loopback-only DCF negative controls and numeric XLSX rate checks on issuer fixture."""
import io
import shutil
import sys
from urllib.parse import urlsplit

from openpyxl import load_workbook
from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Supply the issuer fixture loopback address")

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for fault in ("amount", "receipt", "missing", "empty-detail", "cash", None):
        page = browser.new_page(service_workers="block", viewport={"width":1440,"height":960})
        page.set_default_timeout(25000)
        errors = []
        page.on("pageerror",lambda exc: errors.append(str(exc)))
        page.route("**/*",lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())

        def alter(route):
            response = route.fetch()
            data = response.json()
            row = next(r for r in (data if isinstance(data,list) else data["rows"]) if r["ticker"]=="AAPL")
            if fault == "cash":
                # Summary and history still agree on CFO minus capex, but
                # the summary lost its evidence of the payment duration.
                del row["period_starts"]["capex"]
                del row["evidence"]["capex"]["start"]
            if fault == "amount":
                row["metrics"]["revenue"] *= 2
            if fault == "receipt":
                row["evidence"]["revenue"]["accession"] = "0000320193-26-900009"
            route.fulfill(response=response,json=data)

        if fault == "missing":
            page.route(url+"index-financials/0000320193.json",lambda r:r.abort())
        elif fault == "empty-detail":
            def empty_detail(route):
                response = route.fetch()
                packet = response.json()
                packet["history"] = []
                route.fulfill(response=response, json=packet)
            page.route(url+"index-financials/0000320193.json", empty_detail)
        elif fault:
            page.route(url+"index-data/chunk-0000.json",alter)
        page.goto(url+"#models")
        expect(page.locator("html:not([data-preparing])")).to_have_count(1, timeout=30000)
        studio = page.locator("#valuation-studio")
        studio.get_by_label("Find company for financial model",exact=True).fill("AAPL")
        studio.get_by_role("button",name="Open model",exact=True).first.click()
        panel = studio.locator("#financial-model-panel")
        if fault == "cash":
            cell = panel.locator(".val-kpi").filter(has_text="Free cash flow ($m)").locator("strong")
            expect(cell).to_have_text("—")
        studio.get_by_role("tab",name="Assumptions & forecast",exact=True).click()
        proxy = panel.get_by_label("FCFF proxy / NOPAT (×)", exact=True)
        if fault == "cash":
            expect(proxy).to_have_value("")
            expect(panel).to_contain_text("No verified historical FCFF conversion")
            expect(panel.get_by_role("table",name="DCF forecast",exact=True)).to_have_count(0)
            with page.expect_download() as download:
                studio.get_by_role("button",name="Download formatted Excel (.xlsx)",exact=True).click()
            held = load_workbook(io.BytesIO(download.value.path().read_bytes()),data_only=True)
            assert {"DCF forecast","Sensitivity","Valuation bridge"}.isdisjoint(held.sheetnames)
            flows = {r[0]: r[1:] for r in held["Cash flow statement"].values}
            assert flows["Free cash flow (CFO − capex)"][-1] is None
            panel.get_by_label("Cash-flow method").select_option("bridge")
            expect(panel.get_by_label("Capex / revenue (%)")).to_have_value("")
            panel.get_by_label("Cash-flow method").select_option("proxy")
        if fault is None:
            assert abs(float(proxy.input_value())-16/15)<1e-8
        for label,value in [("Revenue growth (%)",6),("Operating margin (%)",23),("Tax rate on EBIT (%)",20),
                            ("Discount rate / WACC (%)",3.04),("Terminal growth (%)",3.01),
                            ("Forecast years",5),("FCFF proxy / NOPAT (×)",0.8)]:
            panel.get_by_label(label,exact=True).fill(str(value))
        studio.get_by_role("tab",name="Valuation & sensitivity",exact=True).click()
        grid = panel.get_by_role("table",name="Sensitivity",exact=True)
        if fault in ("amount","receipt","missing","empty-detail"):
            expect(panel).to_contain_text("DCF withheld")
            expect(grid).to_have_count(0)
        else:
            expect(grid).to_contain_text("3.04%")
            expect(grid).to_contain_text("3.01%")
        with page.expect_download() as download:
            studio.get_by_role("button",name="Download formatted Excel (.xlsx)",exact=True).click()
        book = load_workbook(io.BytesIO(download.value.path().read_bytes()),data_only=True)
        assert "Income statement" in book.sheetnames
        if fault in ("missing", "empty-detail"):
            for warning in ("Historical detail could not be loaded", "Embedded summary only", "DCF withheld"):
                expect(panel).to_contain_text(warning)
                for statement in ("Income statement", "Balance sheet", "Cash flow statement"):
                    assert warning in book[statement]["A4"].value
                assert any(r[0] == "Coverage" and warning in r[1] for r in book["Sources and notes"].values)
        else:
            expect(panel).not_to_contain_text("Historical detail could not be loaded")
        if fault in ("amount","receipt","missing","empty-detail"):
            assert not {"DCF forecast","Sensitivity","Valuation bridge","Time-period projections"} & set(book.sheetnames)
        else:
            notes = list(book["Sources and notes"].values)
            origin = "Analyst input. No verified historical default." if fault == "cash" else "Analyst input."
            assert any(r[:2] == ("FCFF conversion",origin) for r in notes)
            for address,rate in (("D6",.0301),("A9",.0304)):
                cell = book["Sensitivity"][address]
                assert abs(cell.value-rate)<1e-12 and cell.number_format=="0.0#########%"
            assert book["Sensitivity"]["D9"].value>0 and book["Sensitivity"]["E9"].value is None
        if fault in ("amount","receipt","missing","empty-detail"):
            studio.get_by_role("tab",name="Scenario analysis",exact=True).click()
            expect(studio.get_by_role("button",name="Download formatted Excel (.xlsx)",exact=True)).to_be_disabled()
            expect(panel.get_by_role("table",name="DCF scenario comparison")).to_have_count(0)
        else:
            studio.get_by_role("tab",name="Assumptions & forecast",exact=True).click()
            panel.get_by_label("Terminal growth (%)",exact=True).fill("3")
            panel.get_by_label("Discount rate / WACC (%)",exact=True).fill("3.00000000001")
            expect(panel).to_contain_text("below display precision")
            studio.get_by_role("tab",name="Valuation & sensitivity",exact=True).click()
            expect(grid).to_have_count(0)
        if fault in ("missing", "empty-detail"):
            page.unroute(url+"index-financials/0000320193.json")
            studio.get_by_label("Find company for financial model", exact=True).fill("AAPL")
            studio.get_by_role("button", name="Open model", exact=True).first.click()
            expect(studio.locator("#annual-receipts")).to_be_visible()
            expect(studio).not_to_contain_text("Historical detail could not be loaded")
            with page.expect_download() as retry:
                studio.get_by_role("button",name="Download formatted Excel (.xlsx)",exact=True).click()
            recovered = load_workbook(io.BytesIO(retry.value.path().read_bytes()),data_only=True)
            assert "Embedded summary only" not in str(recovered["Income statement"]["A4"].value)
        assert not errors, errors
        page.close()
        print(fault or "matched","passed",flush=True)
    browser.close()
