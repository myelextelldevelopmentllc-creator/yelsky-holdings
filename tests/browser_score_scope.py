"""Exercise historical 3M disclosures on a December 25 SEC archive served locally."""
import shutil
import sys
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright


def check(browser, url, width):
    page = browser.new_page(viewport={"width": width, "height": 990}, service_workers="block")
    page.set_default_timeout(30000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
    try:
        page.goto(url+"#universe", wait_until="domcontentloaded")
        expect(page.locator("html:not([data-preparing])")).to_have_count(1, timeout=90000)
        panel = page.locator("#annual-diagnostics")
        panel.locator("summary").first.click()
        search = panel.get_by_label("Ticker or CIK")
        issuer = panel.get_by_label("SEC issuer")
        count = panel.get_by_role("status")
        load = panel.get_by_text("Load annual facts", exact=True)
        next_page = panel.get_by_role("button", name="More listings")
        expect(count).to_have_text("1–100 of 5804 listings")
        expect(issuer.locator("option")).to_have_count(101)
        next_page.focus()
        page.keyboard.press("Enter")
        expect(count).to_have_text("101–200 of 5804 listings")
        expect(issuer).to_be_focused()
        issuer.select_option(index=1)
        expect(load).to_be_enabled()
        panel.get_by_role("button", name="Previous listings").click()
        expect(load).to_be_disabled()
        search.fill("0000066740")
        issuer.select_option(index=1)
        expect(issuer.locator("option:checked")).to_contain_text("MMM")
        load.click()
        expect(panel).to_contain_text("MMM · Fiscal year ending 2025-12-31")
        period = panel.get_by_label("Fiscal year end")
        market = panel.get_by_label("FY-end market equity")
        issuance = panel.get_by_label("Issued common")
        turnover = panel.locator("tbody tr").filter(has_text="Asset turnover improved")
        expect(turnover).to_contain_text("Withheld")
        expect(panel).to_contain_text("Turnover comparison and F-score withheld")
        # A scenario amount exercises the formula, not a published stock price.
        market.fill("100000000000")
        issuance.select_option("no")
        expect(panel).to_contain_text("Altman Z proxy · 4.52044")
        period.select_option(label="2024-12-31")
        expect(issuance).to_have_value("")
        expect(market).to_have_value("")
        market.fill("100000000000")
        expect(panel).to_contain_text("Altman Z proxy · —")
        expect(panel).to_contain_text("DuPont ROE withheld · Continuing and consolidated operations")
        cash = panel.locator("#annual-cash-checks tbody tr").filter(has_text="Free cash flow")
        expect(cash).to_contain_text("638,000,000")
        expect(cash).to_contain_text("5,065,000,000")
        note = panel.get_by_role("link", name="Discontinued operations")
        expect(note).to_have_attribute("href", "https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/R12.htm")
        search.fill("no_such_company")
        expect(issuer).to_be_disabled()
        expect(load).to_be_disabled()
        expect(panel.locator("table,a")).to_have_count(0)
        expect(count).to_have_text("No matching listings")
        search.fill("MSFT")
        issuer.select_option(index=1)
        load.click()
        expect(panel).to_contain_text("MSFT · Fiscal year ending 2026-06-30")
        expect(cash).to_contain_text("66,987,000,000")
        expect(panel).not_to_contain_text("discontinued operations")
        expect(note).to_have_count(0)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        assert not errors, errors
        print(width, "listing pages, current vs prior year scope, 3M and Microsoft controls passed", flush=True)
    finally:
        page.close()


if __name__ == "__main__":
    origin = sys.argv[1].rstrip("/")+"/"
    if urlsplit(origin).hostname != "127.0.0.1" or urlsplit(origin).scheme != "http":
        raise SystemExit("Pass a local December 25 comparison report")
    with sync_playwright() as pw:
        chrome = pw.chromium.launch(executable_path=shutil.which("chromium") or pw.chromium.executable_path)
        for target in (1440, 320, 390, 1280, 1920, 2560, 3440):
            check(chrome, origin, target)
        chrome.close()
