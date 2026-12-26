"""Read-only annual sales comparison on a local December 2026 SEC archive."""
import csv
import shutil
import sys
from urllib.parse import urlsplit

from openpyxl import load_workbook
from playwright.sync_api import expect, sync_playwright


def check(browser, origin, width):
    assert urlsplit(origin).hostname == "127.0.0.1" and origin.endswith("/")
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
        page.goto(origin + "#models", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady === true", timeout=60000)
        search = page.get_by_role("searchbox", name="Find company for financial model")
        search.fill("3M CO")
        outside.clear()
        page.get_by_role("button", name="Open model", exact=True).click()
        panel = page.locator("#annual-receipts")
        tab = page.get_by_role("tab", name="Extended research")
        if not panel.count() and tab.count():
            tab.click()
        summary = panel.locator("summary").first
        summary.focus()
        summary.press("Enter")
        period = panel.get_by_label("Fiscal year end")
        view = panel.get_by_label("Statement view")
        period.select_option("2022-12-31")
        expect(panel).to_contain_text("MMM · SEC annual USD")
        expect(panel.locator("tbody tr").first).to_contain_text("26,161,000,000")
        panel.get_by_label("Compare prior year").check()
        query = panel.get_by_label("Filter comparison lines")
        query.fill("RevenueFromContractWithCustomerExcludingAssessedTax")
        scope = panel.get_by_label("Comparison scope")
        scope.select_option("review")
        expect(panel.locator("tbody tr")).to_have_count(1)
        cells = panel.locator("tbody tr").first.locator("td")
        assert cells.all_inner_texts()[1:5] == ["26,161,000,000", "35,355,000,000", "—", "—"]
        expect(panel).to_contain_text("Reporting scope changed")
        expect(panel.locator('a[href$="/000006674025000006/R12.htm"]')).to_have_count(1)
        with page.expect_download() as download:
            panel.get_by_role("button", name="Comparison CSV").click()
        with download.value.path().open(encoding="utf-8-sig", newline="") as stream:
            data = list(csv.reader(stream))
        assert data[1][2:10] == ["revenue", "USD", "26161000000", "35355000000", "", "USD", "",
                                "Reporting scope changed"]
        assert data[1][10:12] == ["2025-02-05", "0000066740-25-000006"]
        assert data[1][12].endswith("/000006674025000006/R12.htm")
        assert data[2] == []
        assert all(k in str(data[4:]) for k in ("0000066740-25-000006", "0000066740-23-000014"))
        with page.expect_download() as download:
            panel.get_by_role("button", name="Comparison XLSX").click()
        with download.value.path().open("rb") as stream:
            book = load_workbook(stream, data_only=True)
            sheet = book.worksheets[0]
            assert [sheet.cell(7, i).value for i in range(5, 11)] == [
                26161000000, 35355000000, None, "USD", None, "Reporting scope changed"]
            assert sheet.cell(7, 13).value == data[1][12]
            book.close()
        scope.select_option("changes")
        expect(panel.locator("tbody tr")).to_have_count(0)
        scope.select_option("all")
        query.fill("net income")
        expect(panel.locator("tbody tr").first).to_contain_text("-144,000,000")
        query.fill("ResearchAndDevelopmentExpense")
        assert cells.all_inner_texts()[1:5] == ["800,000,000", "1,200,000,000", "—", "—"]
        view.select_option("Factors")
        factor = panel.locator("tbody tr").first
        expect(factor.locator("td").nth(1)).to_have_text("—")
        expect(factor.locator("td").nth(2)).to_have_text("16.7")
        factor_date = panel.get_by_label("Factor filings before")
        factor_date.fill("2025-02-05")
        expect(panel.locator('a[href$="/000006674025000006/R12.htm"]')).to_have_count(0)
        expect(panel).not_to_contain_text("Reporting scope changed")
        factor_date.fill("2025-02-06")
        expect(panel).to_contain_text("Reporting scope changed")
        view.select_option("Mix")
        expect(panel.locator("tbody tr").filter(has_text="Reporting scope changed").first).to_be_visible()
        with page.expect_download() as download:
            panel.get_by_role("button", name="Common-size CSV").click()
        with download.value.path().open(encoding="utf-8-sig", newline="") as stream:
            common = next(csv.DictReader(stream))
        assert common["Change pp"] == "" and common["Review"] == "Reporting scope changed"
        period.select_option("2023-12-31")
        view.select_option("Income")
        query.fill("RevenueFromContractWithCustomerExcludingAssessedTax")
        expect(panel.locator("tbody tr").first).to_contain_text("-5.93")
        expect(panel).not_to_contain_text("Reporting scope changed")
        query.fill("ResearchAndDevelopmentExpense")
        assert cells.all_inner_texts()[1:4] == ["700,000,000", "800,000,000", "-100,000,000"]
        expect(cells.nth(4)).to_contain_text("-12.5")
        period.select_option("2021-12-31")
        query.fill("RevenueFromContractWithCustomerExcludingAssessedTax")
        expect(panel.locator("tbody tr").first).to_contain_text("+9.85")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        assert not errors and not outside, (errors, outside)
        print(width, "3M raw, scope, factors, common size, CSV and XLSX passed", flush=True)
    finally:
        page.close()


if __name__ == "__main__":
    origin = sys.argv[1].rstrip("/") + "/"
    if urlsplit(origin).hostname != "127.0.0.1":
        raise SystemExit("Expected loopback report URL")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium") or pw.chromium.executable_path)
        for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
            check(browser, origin, width)
        browser.close()
