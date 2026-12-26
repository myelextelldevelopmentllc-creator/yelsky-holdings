"""3M annual diagnostics on the December 25 archive and two SEC filing replays."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


CIK = "0000066740"
OLDER = {"filed": "2021-02-04", "accession": "0001558370-21-000737"}
REVISED = {"filed": "2022-02-09", "accession": "0000066740-22-000010"}
NOTE = "https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/R11.htm"


def filing_columns(packet, prior):
    """Use filed columns for a matched cash and earnings replay. No gross profit assumption."""
    history = packet["history"]
    assert [h["period_end"] for h in history[-2:]] == ["2021-12-31", "2020-12-31"]
    # Reported amounts and receipt links in docs/ANNUAL_CASH_CHECKS.md.
    # R3, R5 and R10 for FY2021, R2, R4 and R9 for the original FY2020.
    fields = {
        "revenue": ("Revenues", 35355, 32184),
        "operating_income": ("OperatingIncomeLoss", 7369, 7161),
        "net_income": ("NetIncomeLoss", 5921, 5449),
        "operating_cash": ("NetCashProvidedByUsedInOperatingActivities", 7454, 8113),
        "capex": ("PaymentsToAcquirePropertyPlantAndEquipment", 1603, 1501),
        "assets": ("Assets", 47072, 47344),
        "equity": ("StockholdersEquity", 15046, 12867),
        "retained_earnings": ("RetainedEarningsAccumulatedDeficit", 45821, 43821),
        "liabilities": ("Liabilities", 31955, 34413),
        "current_assets": ("AssetsCurrent", 15403, 14982),
        "current_liabilities": ("LiabilitiesCurrent", 9035, 7948),
        "debt_noncurrent": ("LongTermDebtNoncurrent", 16056, 17989),
    }
    for i, record in enumerate(history[-2:]):
        for key, (tag, *values) in fields.items():
            assert record["values"][key] == values[i] * 1_000_000
            source = prior if i else REVISED
            record["evidence"][key] = dict(source, tag=tag)
        if i and prior == OLDER:
            record["values"].update(net_income=5_384_000_000, retained_earnings=43_761_000_000)
            # Other dates from the published history stay intact. These checks use only
            # the lines above and the previous opening balance.
    history.append({
        "period_end": "2019-12-31",
        "values": {"assets": 44_659_000_000},
        "evidence": {"assets": dict(OLDER, tag="Assets")},
    })


def check(browser, origin, width):
    if urlsplit(origin).hostname != "127.0.0.1" or urlsplit(origin).scheme != "http" or not origin.endswith("/"):
        raise ValueError("Supply the loopback archive URL")
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    page.set_default_timeout(30000)
    errors, deliveries = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(origin) else route.abort())
    prior = None

    def packet(route):
        response = route.fetch(max_redirects=0)
        deliveries.append(prior)
        if prior is None:
            route.fulfill(response=response)
            return
        body = response.json()
        filing_columns(body, REVISED if prior == "missing start" else prior)
        if prior == "missing start":
            # Negative control. The summary alone cannot mend a bound receipt.
            current = body["history"][-3]
            assert current["period_end"] == "2021-12-31"
            current["period_starts"] = {"net_income": "2021-01-01"}
            current["evidence"]["net_income"].update(
                cik=CIK, currency="USD", unit="USD", form="10-K", taxonomy="us-gaap",
                end="2021-12-31", value=current["values"]["net_income"],
            )
        route.fulfill(response=response, json=body)

    page.route(origin + "index-financials/" + CIK + ".json", packet)
    try:
        page.goto(origin + "#universe", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady === true", timeout=90000)
        panel = page.locator("#annual-diagnostics")
        panel.locator("summary").first.click()
        search = panel.get_by_label("Ticker or CIK")
        issuer = panel.get_by_label("SEC issuer")
        period = panel.get_by_label("Fiscal year end")
        load = panel.get_by_role("button", name="Load annual facts")
        market = panel.get_by_label("FY-end market equity")
        issued = panel.get_by_label("Issued common")
        note = panel.get_by_role("link", name="Pension accounting")
        search.fill(CIK)
        issuer.select_option(index=1)
        expect(issuer.locator("option:checked")).to_contain_text("MMM")
        rows = panel.locator("#annual-cash-checks tbody tr")

        def cols(label):
            return rows.filter(has_text=label).locator("td")

        cash, accruals = cols("Cash conversion"), cols("Accruals / average assets")
        roa = panel.locator("tbody tr").filter(has_text="ROA improved")
        cases = [None, OLDER, "missing start", REVISED, None]
        for prior in cases:
            load.click()
            expect(panel).to_contain_text("MMM · Fiscal year ending 2025-12-31", timeout=30000)
            expect(note).to_have_count(0)
            period.select_option(label="2021-12-31")
            expect(market).to_have_value("")
            expect(issued).to_have_value("")
            expect(panel).to_contain_text("Piotroski F-score · Incomplete")
            expect(cols("Free cash flow").nth(2)).to_have_text("5,851,000,000")
            expect(cols("Free cash flow").nth(3)).to_have_text("6,612,000,000")
            expect(cols("Free cash flow").nth(4)).to_have_text("-11.50938%")
            if prior == "missing start":
                expect(cash.nth(2)).to_have_text("—")
                expect(cash.nth(3)).to_have_text("1.4889")
                expect(cash.nth(4)).to_have_text("—")
                expect(accruals.nth(2)).to_have_text("—")
                expect(roa).to_contain_text("Missing")
                expect(note).to_have_count(0)
                continue
            expect(cash.nth(2)).to_have_text("1.25891")
            if prior is None:
                # The archive contains revised 2020 income, and no 2019 opening assets.
                expect(cash.nth(4)).to_have_text("-0.22999×")
                expect(accruals.nth(4)).to_have_text("—")
                expect(roa).to_contain_text("Missing")
                expect(note).to_have_count(0)
                continue
            market.fill("100000000000")  # Scenario only, not an observed price.
            issued.select_option("yes")
            expect(panel).to_contain_text("Altman Z proxy · 4.67046")
            expect(panel).to_contain_text("Piotroski F-score · Incomplete")
            expect(accruals.nth(2)).to_have_text("-3.24733")
            expect(panel.locator("tbody tr").filter(has_text="Positive ROA")).to_contain_text("Yes")
            if prior == OLDER:
                expect(roa).to_contain_text("Withheld")
                expect(cash.nth(3)).to_have_text("1.50687")
                expect(accruals.nth(3)).to_have_text("-5.93242")
                for line in (cash, accruals):
                    expect(line.nth(4)).to_have_text("—")
                    expect(line.nth(5)).to_contain_text("Pension accounting")
                expect(note).to_have_attribute("href", NOTE)
                expect(note).to_contain_text(REVISED["filed"])
                expect(panel).to_contain_text("ROA improvement and F-score withheld")
                expect(panel).not_to_contain_text("2.68508 pp")
                expect(panel).not_to_contain_text("-0.24796×")
            else:
                expect(roa).to_contain_text("Yes")
                expect(cash.nth(3)).to_have_text("1.4889")
                expect(cash.nth(4)).to_have_text("-0.22999×")
                expect(accruals.nth(3)).to_have_text("-5.79112")
                expect(accruals.nth(4)).to_have_text("2.54378 pp")
                expect(note).to_have_count(0)
            panel.get_by_text("Inspect dated inputs", exact=True).click()
            income = panel.locator("tbody tr").filter(has_text="2020-12-31").filter(has_text="net_income")
            expect(income).to_contain_text(prior["accession"])
            expect(income).to_contain_text("5,384,000,000" if prior == OLDER else "5,449,000,000")
            panel.get_by_text("Inspect dated inputs", exact=True).click()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        assert deliveries[-len(cases):] == cases
        search.fill("MSFT")
        expect(panel.locator("a,table")).to_have_count(0)
        issuer.select_option(index=1)
        load.click()
        expect(panel).to_contain_text("MSFT · Fiscal year ending 2026-06-30", timeout=30000)
        expect(cols("Free cash flow").nth(2)).to_have_text("66,987,000,000")
        expect(note).to_have_count(0)
        assert not errors, errors
        print(width, "archived 3M, mixed and revised receipts, repeat and MSFT control passed", flush=True)
    finally:
        page.close()


if __name__ == "__main__":
    url = sys.argv[1].rstrip("/") + "/"
    with sync_playwright() as pw:
        chrome = pw.chromium.launch(executable_path=shutil.which("chromium") or pw.chromium.executable_path)
        for target in (320, 390, 1280, 1440, 1920, 2560, 3440):
            check(chrome, url, target)
        chrome.close()
