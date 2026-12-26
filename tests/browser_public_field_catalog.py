"""Verify field search, evidence, date and CIK isolation on a local SEC report."""
import argparse
import csv
from pathlib import Path
import shutil
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

WIDTHS = (1440, 1280, 1920, 2560, 3440, 320, 390)
# USD millions, as in the original SEC statements cited in SEC_FIELD_CATALOG.md.
ACTUAL = {
    "0000320193": (478834, 158063, 132175, 145097, 9041, 404548, 292455,
                   112093, 173857, 169915, 36305, None, 233602, 245232, 13700),
    "0000789019": (331839, 155237, 133749, 182935, 115948, 758376, 315989,
                   442387, 207710, 168825, 20935, None, 225465, 106374, 328265),
}
METRICS = ("revenue", "operating_income", "net_income", "operating_cash", "capex", "assets",
           "liabilities", "equity", "current_assets", "current_liabilities", "cash",
           "interest_expense", "gross_profit", "cost_of_revenue", "retained_earnings")


def verify(browser, url, width, archive, captures):
    page = browser.new_page(viewport={"width": width, "height": 990}, service_workers="block")
    page.set_default_timeout(30000)
    errors, unexpected = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def local(route):
        address = route.request.url
        if address.startswith(url):
            return route.continue_()
        if "sec.gov" in address or "FLDS" in address.upper() or "private-marker" in address:
            unexpected.append(urlsplit(address).hostname)
        route.abort()

    page.route("**/*", local)
    query = page.locator("#terminal-command-query")
    options = page.locator("#terminal-command-results [role=option]")
    panel = page.locator("#shell-sec-fields")
    picker = panel.get_by_label("Public SEC field")
    clock = page.locator("#shell-filing-clock")

    def run(text):
        page.keyboard.press("Control+k")
        query.fill(text)
        expect(page.locator(
            "#terminal-command-results [aria-selected=true]")).to_have_count(1)
        query.press("Enter")
        expect(query).to_be_hidden()

    def dates(through):
        if not clock.evaluate("el => el.open"):
            clock.locator("summary").click()
        clock.locator("input").fill(through)
        clock.get_by_text("Link dates", exact=True).click()

    def export(cik, metric, amount, filed, end, before):
        with page.expect_download() as event:
            panel.get_by_role("button", name="Export field CSV").click()
        file = event.value
        assert file.suggested_filename == f"SEC-{cik}-{metric}-{end}.csv"
        with file.path().open(encoding="utf-8-sig", newline="") as stream:
            rows = list(csv.DictReader(stream))
        assert len(rows) == 1 and len(rows[0]) == 22 and None not in rows[0]
        row = rows[0]
        assert row["Issuer"] == "CIK " + cik and row["Field ID"] == "sec.annual." + metric
        assert row["Scale"] == "1" and row["Unit"] == row["Currency"] == "USD"
        assert int(row["Value"]) == amount and row["Filed"] == filed and row["Period end"] == end
        assert row["Before (exclusive)"] == before and row["Classification"] == "Reported"
        assert row["Start"] == ("" if archive else "2025-10-01")
        assert row["Accession"] == panel.locator("a").inner_text()
        assert row["Filing index"] == panel.locator("a").get_attribute("href")
        assert "private-marker" not in str(row)

    try:
        page.goto(url, wait_until="domcontentloaded")
        expect(page.locator("html:not([data-preparing])")).to_have_count(1, timeout=90000)
        page.evaluate("document.getElementById('brain-query').value='private-marker'")
        if archive:
            for cik, amounts in ACTUAL.items():
                records = page.evaluate(
                    "({cik,fields})=>fields.map(key=>YelskySEC.annual(cik,key))", {"cik": cik, "fields": METRICS})
                for metric, expected, item in zip(METRICS, amounts, records, strict=True):
                    if expected is None:
                        assert item is None
                        continue
                    assert item["cik"] == cik and item["metric"] == metric
                    assert item["unit"] == "USD" and item["value"] == expected * 1_000_000
        run("CIK 320193 FA")
        page.keyboard.press("Control+k")
        query.fill("FLDS current")
        expect(options).to_have_count(2)
        query.press("Enter")
        expect(query).to_be_visible()
        query.fill("FLDS private-marker")
        expect(options).to_have_count(0)
        query.press("Escape")
        run("FLDS sales <GO>")
        expect(picker).to_be_focused()
        expect(picker).to_be_in_viewport()
        expect(picker).to_have_value("revenue")
        expect(page.locator("#shell-metric")).to_be_hidden()
        expect(page.locator("#shell-evidence")).to_be_hidden()
        expect(panel).to_contain_text("AAPL · CIK 0000320193")
        expect(panel).to_contain_text("CIK 0000320193")
        expect(panel).to_contain_text("USD × 1")
        expect(panel).not_to_contain_text("private-marker")
        expect(panel.locator("a")).to_have_attribute("rel", "noopener noreferrer")
        assert panel.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
        assert page.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1")
        day = "2026-11-03" if archive else "2026-11-01"
        accession = "0000320193-26-000026" if archive else "0000320193-26-900001"
        expect(panel.locator("a")).to_have_attribute("href", "https://www.sec.gov/Archives/edgar/data/"
            f"320193/{accession.replace('-', '')}/{accession}-index.htm")
        if archive:
            expect(panel).to_contain_text("3090 of 4464 eligible")
            expect(panel).to_contain_text("Start unknown")
        if captures:
            captures.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=captures / f"field-{'archive' if archive else 'fixture'}-{width}.png")
        dates("2026-10-31")
        expect(panel.locator("a")).to_have_count(0)
        expect(panel.locator("button")).to_have_count(0)
        expect(panel).to_contain_text("Outside the linked filing dates")
        expect(panel).not_to_contain_text(accession)
        dates(day)
        export("0000320193", "revenue", 478834000000 if archive else 120, day,
               "2026-09-26" if archive else "2026-09-30", "2026-11-04" if archive else "2026-11-02")
        run("CIK 789019 FA")
        # Independent inspector retains its selected issuer until explicit replacement.
        expect(panel).to_contain_text("CIK 0000320193")
        page.locator("#shell-inspect-selection").click()
        expect(panel).to_contain_text("CIK 0000789019")
        expect(panel).not_to_contain_text(accession)
        run("FLDS CFO")
        expect(picker).to_have_value("operating_cash")
        if archive:
            export("0000789019", "operating_cash", 182935000000, "2026-07-29", "2026-06-30", "2026-11-04")
        else:
            expect(panel.locator("a")).to_have_count(0)
            expect(panel).to_contain_text("Missing value")
        picker.select_option("interest_expense")
        expect(panel.locator("button")).to_have_count(0)
        expect(panel.locator("a")).to_have_count(0)
        clock.get_by_text("Unlink and restore", exact=True).click()
        page.locator("#shell-research-group").select_option("A")
        page.locator("#shell-inspector-group").select_option("A")
        run("CIK 320193 FA")
        run("FLDS RevenueFromContractWithCustomerExcludingAssessedTax")
        expect(panel.locator("a")).to_have_text(accession)
        run("MSFT FA")
        expect(panel).to_contain_text("CIK 0000789019")
        expect(panel).not_to_contain_text(accession)
        panel.locator(":scope > summary").click()
        expect(page.locator("#shell-metric")).to_be_visible()
        expect(page.locator("#shell-evidence")).to_contain_text("MSFT")
        expect(panel.locator("a")).to_have_count(0)
        assert not errors and not unexpected, (errors, unexpected)
        print(width, "archive" if archive else "fixture", "field catalog, SEC dates, CSV and issuer isolation passed",
              flush=True)
    finally:
        page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--width", type=int, choices=WIDTHS)
    parser.add_argument("--archive", action="store_true", help="Use the December 25, 2026 snapshot")
    parser.add_argument("--captures", type=Path)
    args = parser.parse_args()
    endpoint = urlsplit(args.url)
    if endpoint.hostname != "127.0.0.1" or endpoint.scheme != "http" or endpoint.username or endpoint.password:
        parser.error("Supply a local test URL")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium") or pw.chromium.executable_path)
        for size in WIDTHS if args.width is None else (args.width,):
            verify(browser, args.url.rstrip("/") + "/", size, args.archive, args.captures)
        browser.close()
