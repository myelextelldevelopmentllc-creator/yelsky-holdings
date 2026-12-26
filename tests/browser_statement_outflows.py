"""Models cash-flow sign guard. Loopback only. --archive uses unmodified SEC files."""
from io import BytesIO
import re
import shutil
import sys
from urllib.parse import urlsplit

from openpyxl import load_workbook
from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Run against loopback.")
archive = "--archive" in sys.argv


def negative(values, evidence):
    values.update(capex=-3_000_000, operating_cash=7_000_000, free_cash_flow=10_000_000)
    for key in ("capex", "operating_cash"):
        if "value" in evidence[key]:
            evidence[key]["value"] = values[key]


def data(route):
    response = route.fetch()
    packet = response.json()
    if "history" in packet:
        negative(packet["history"][0]["values"], packet["history"][0]["evidence"])
    else:
        for row in packet["rows"]:
            if row["ticker"] == "AAPL":
                negative(row["metrics"], row["evidence"])
    route.fulfill(response=response, json=packet)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        if not archive:
            page.route(url+"index-financials/*.json", data)
            page.route(url+"index-data/*.json", data)
        page.goto(url+"#models", wait_until="domcontentloaded")
        ticker = "SAH" if archive else "AAPL"
        page.get_by_label("Find company for financial model").fill(ticker)
        model = page.get_by_label("Select company for financial model")
        issuer = model.locator("option").filter(has_text=re.compile("^"+ticker+" · ")).first
        model.select_option(value=issuer.get_attribute("value"))
        panel = page.locator("#financial-model-panel")
        expect(panel.locator(".val-kpi").filter(has_text="Free cash flow").locator("strong")).to_have_text("—")
        expect(panel).to_contain_text("nonnegative PP&E payment")
        panel.locator(".trend-controls").get_by_text("Free cash flow").click()
        if archive:
            expect(panel.locator(".financial-trend svg")).to_have_count(0)
        receipts = page.locator("#annual-receipts")
        receipts.locator("summary").first.click()
        view = receipts.get_by_label("Statement view")
        view.select_option("Ratios")
        first = receipts.locator("tbody tr").first
        expect(first.locator("td").nth(1)).to_have_text("—")
        view.select_option("Factors")
        expect(first.locator("td").nth(3)).to_have_text("—")
        view.select_option("Cash")
        payment = receipts.locator("tbody tr").filter(has_text="capex")
        expect(payment.locator("td").nth(1)).to_have_text("-149,900,000" if archive else "-3,000,000")
        if archive:
            expect(payment.locator("a")).to_have_text("0001628280-26-010570")
        receipts.locator("summary").first.click()
        page.get_by_role("tab", name="Historical statements", exact=True).click()
        amount = "-149.9" if archive else "-3.0"
        expect(panel.locator("tr").filter(has_text="Capital expenditure").locator("td").last).to_have_text(amount)
        expect(panel.locator("tr").filter(has_text="Free cash flow").locator("td").last).to_have_text("—")
        with page.expect_download() as download:
            page.get_by_role("button", name="Download formatted Excel (.xlsx)", exact=True).click()
        book = load_workbook(BytesIO(download.value.path().read_bytes()), data_only=True)
        sheet = {r[0]: r for r in book["Cash flow statement"].values}
        assert sheet["Capital expenditure (cash outlay)"][-1] == float(amount)
        assert sheet["Free cash flow (CFO − capex)"][-1] is None
        assert "DCF forecast" not in book.sheetnames
        page.get_by_role("tab", name="10-Q & assumptions", exact=True).click()
        expect(panel.locator("tr").filter(has_text="Annual CFO less capex").locator("td").last).to_have_text("—")
        page.get_by_role("tab", name="Assumptions & forecast", exact=True).click()
        proxy = panel.get_by_label("FCFF proxy / NOPAT (×)")
        expect(proxy).to_have_value("")
        proxy.fill("0.75")
        expect(panel.locator("caption").filter(has_text="DCF forecast")).to_be_visible()
        panel.get_by_label("Cash-flow method").select_option("bridge")
        expect(panel.get_by_label("Capex / revenue (%)")).to_have_value("")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors, errors
        print(width, "archive" if archive else "fixture", "signed receipt, FCF, XLSX and defaults passed", flush=True)
        page.close()
    browser.close()
