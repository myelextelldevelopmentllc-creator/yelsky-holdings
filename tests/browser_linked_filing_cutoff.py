"""Linked Filing panel on an unchanged December 25 SEC archive served locally."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check(browser, origin, width):
    if urlsplit(origin).hostname != "127.0.0.1" or not origin.endswith("/"):
        raise ValueError("Supply a loopback report URL")
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    page.set_default_timeout(15000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
    panel = page.locator("#terminal-filing")
    shares = panel.locator(":scope > section").first
    bridge = panel.locator("#eps-share-bridge")
    accounts = panel.locator("#issuer-accounts")
    before = accounts.get_by_label("Filings before")
    clock = page.locator("#shell-filing-clock")

    def select(ticker):
        page.keyboard.press("Control+k")
        query = page.locator("#terminal-command-query")
        query.fill(ticker + " FA")
        query.press("Enter")
        expect(panel).to_be_visible()
        expect(panel.locator(":scope > h2")).to_contain_text(ticker)

    def link(through, exclusive):
        clock.locator("input").fill(through)
        clock.get_by_text("Link dates", exact=True).click()
        expect(before).to_have_value(exclusive)
        expect(before).not_to_be_editable()
        expect(panel).to_contain_text("Filed before " + exclusive)

    try:
        page.goto(origin, wait_until="domcontentloaded")
        expect(page.locator("html:not([data-preparing])")).to_have_count(1, timeout=60000)
        select("MSFT")
        expect(bridge).to_contain_text("20,000,000")
        expect(shares).to_contain_text("7,426,194,552")
        accounts.locator("summary").first.click()
        expect(accounts).to_contain_text("6 eligible fiscal ends")
        before.fill("2026-09-10")
        accounts.get_by_label("Compare issuer").fill("CHE")
        page.locator("#shell-inspect").click()
        clock.locator("summary").click()
        link("2026-10-27", "2026-10-28")
        expect(bridge).to_have_count(0)
        expect(panel).not_to_contain_text("7,426,194,552")
        expect(panel).not_to_contain_text("0001193125-26-436133")
        expect(panel.locator('a[href*="000119312526436133"]')).to_have_count(0)
        expect(accounts.get_by_label("Compare issuer")).to_have_value("CHE")
        expect(before).to_be_visible()
        link("2026-10-28", "2026-10-29")
        expect(bridge).to_contain_text("20,000,000")
        expect(shares).to_contain_text("7,426,194,552")
        expect(shares.locator("a")).to_have_attribute(
            "href", "https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm")
        clock.get_by_text("Unlink and restore", exact=True).click()
        expect(before).to_have_value("2026-09-10")
        expect(before).to_be_editable()
        expect(accounts.get_by_label("Compare issuer")).to_have_value("CHE")
        expect(panel).to_contain_text("Filed before 2026-12-25")
        link("2026-07-31", "2026-08-01")
        select("AAPL")
        expect(bridge).to_contain_text("58,566,000")
        expect(shares).not_to_contain_text("14,532,182,000")
        expect(panel).not_to_contain_text("0001193125-26-436133")
        expect(before).to_have_value("2026-08-01")
        link("2026-07-30", "2026-07-31")
        expect(bridge).to_have_count(0)
        expect(panel.locator('a[href*="000032019326000020"]')).to_have_count(0)
        link("2026-11-02", "2026-11-03")
        expect(bridge).to_contain_text("58,566,000")
        expect(shares.locator("a")).to_have_count(0)
        link("2026-11-03", "2026-11-04")
        expect(shares).to_contain_text("14,532,182,000")
        expect(shares.locator("a")).to_have_attribute(
            "href", "https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.htm")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        assert not errors, errors
        print(width, "linked filing, annual filter, EPS and share cutoffs passed", flush=True)
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium") or pw.chromium.executable_path)
        for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
            check(browser, sys.argv[1].rstrip("/") + "/", width)
        browser.close()
