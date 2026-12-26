"""Credit review on loopback. --archive-dec25 reads the untouched archived disclosure data."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use the local Graphite fixture or the local archived data replay")
archive = "--archive-dec25" in sys.argv
tags = dict(cash="CashAndCashEquivalentsAtCarryingValue", debt_current="LongTermDebtCurrent",
            operating_income="OperatingIncomeLoss", interest_expense="InterestExpenseNonOperating",
            current_assets="AssetsCurrent", current_liabilities="LiabilitiesCurrent",
            operating_cash="NetCashProvidedByUsedInOperatingActivities", net_income="NetIncomeLoss",
            equity="StockholdersEquity")


def annual(route):
    response = route.fetch()
    data = response.json()
    for row in data["rows"]:
        if row["ticker"] not in ("AAPL", "MSFT"):
            continue
        invalid = row["ticker"] == "MSFT"
        row["ticker"] = "MIXED" if invalid else "SYNTHETIC"
        row["category"] = "operating"
        row["period_end"] = "2026-09-30"
        metrics = dict(cash=20, debt_current=50, operating_income=1, interest_expense=2,
                       current_assets=100, current_liabilities=150, operating_cash=-3, net_income=4, equity=-1)
        row["metrics"].update(metrics)
        row["period_starts"] = {k: "2025-10-01" for k in ("operating_income", "interest_expense",
                                                        "operating_cash", "net_income")}
        # Distinct from the separate share-count filing in the baseline fixture.
        row["evidence"].update({k: dict(filed="2026-11-12", tag=tags[k],
                                       accession=row["cik"] + "-26-910001") for k in metrics})
        if invalid:
            row["evidence"]["operating_cash"]["tag"] = "operating_cash"
            row["evidence"]["interest_expense"]["accession"] = row["cik"] + "-26-910002"
            row["evidence"]["interest_expense"]["filed"] = "2026-11-13"
    route.fulfill(response=response, json=data)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 1280, 1920, 2560, 3440, 320, 390):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        if not archive:
            page.route("**/chunk-*.json", annual)
        page.goto(url+"#universe", wait_until="domcontentloaded")
        panel = page.locator("#credit-review")
        panel.locator("summary").click()
        selector = panel.get_by_label("Screen", exact=True)
        search = panel.get_by_label("Issuer", exact=True)
        if archive:
            # Microsoft FY26 R4 balance sheet in USD millions. No FY interest expense
            # in the retained fields, and no exact starts in this old snapshot.
            search.fill("0000789019")
            expect(panel).to_contain_text("1 of")
            panel.get_by_role("button", name="MSFT", exact=True).click()
            detail = panel.locator("table").last
            expect(detail).to_contain_text("207,710,000,000")
            expect(detail).to_contain_text("168,825,000,000")
            expect(detail).to_contain_text("9,227,000,000")
            expect(detail).to_contain_text("20,935,000,000")
            expect(detail.locator("a").first).to_have_attribute(
                "href", "https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/0001193125-26-323660-index.htm")
            cells = panel.locator("table").first.locator("tbody tr").first.locator("td")
            expect(cells.nth(5)).to_have_text(f"{207710/168825:.2f}")
            expect(cells.nth(4)).to_have_text("—")
            expect(cells.nth(6)).to_have_text("—")
            expect(cells.nth(7)).to_have_text("0")
        else:
            selector.select_option(index=2)
            expect(panel).to_contain_text("1 of 2")
            panel.get_by_text("SYNTHETIC", exact=True).click()
            expect(panel).to_contain_text("Operating cash flow below zero")
            expect(panel.locator("a")).to_have_count(9)
            expect(panel).to_contain_text("2025-10-01 to 2026-09-30")
            if width == 1440 and len(sys.argv) > 2:
                panel.evaluate("node=>node.scrollIntoView({block:'center'})")
                panel.screenshot(path=sys.argv[2])
            selector.select_option(index=6)
            expect(panel).to_contain_text("1 of 2")
            panel.get_by_text("MIXED", exact=True).click()
            expect(panel).to_contain_text("different filing or fiscal interval")
            expect(panel).to_contain_text("missing or incompatible annual evidence")
            expect(panel.locator("a")).to_have_count(8)
            expect(panel.locator('a[href*="/320193/"]')).to_have_count(0)
        search.fill("ZZZZ")
        expect(panel.locator("a")).to_have_count(0)
        expect(panel).to_contain_text("0 of")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "archived SEC balance check" if archive else "positive and invalid controls", "passed", flush=True)
        page.close()
    browser.close()
