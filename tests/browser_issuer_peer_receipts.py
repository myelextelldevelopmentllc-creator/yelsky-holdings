"""Legacy SEC annual panels on a loopback December 25 archive."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def exercise(page, origin):
    page.keyboard.press("Control+k")
    query = page.locator("#terminal-command-query")
    query.fill("MSFT FA")
    query.press("Enter")
    panel = page.locator("#issuer-accounts")
    panel.locator("summary").first.click()
    expect(panel).to_contain_text("6 eligible fiscal ends")
    view = panel.get_by_label("Statement", exact=True)
    before = panel.get_by_label("Filings before")
    peer = panel.get_by_label("Compare issuer")
    status = panel.get_by_role("status")

    def select(ticker):
        peer.fill(ticker)
        peer.press("Enter")

    view.select_option("TTM and EPS")
    expect(panel).to_contain_text("59,957,000,000")
    expect(panel).to_contain_text("7,426,000,000")
    expect(panel).to_contain_text("7,446,000,000")
    expect(panel.locator("a")).to_have_count(7)
    select("AAPL")
    expect(panel).to_contain_text("58,566,000")
    before.fill("2026-10-28")
    expect(panel).not_to_contain_text("20,000,000")
    expect(panel).not_to_contain_text("59,957,000,000")
    expect(panel.locator("a")).to_have_count(1)
    expect(panel.locator("a")).to_have_attribute(
        "href", "https://www.sec.gov/Archives/edgar/data/320193/000032019326000020/0000320193-26-000020-index.htm")
    before.fill("2026-07-31")
    expect(panel.locator("a")).to_have_count(0)
    before.fill("2026-12-25")
    expect(panel).to_contain_text("20,000,000")
    panel.get_by_role("button", name="Clear peer").click()
    view.select_option("Income")
    damaged = []

    def alter_wmt(route):
        response = route.fetch(max_redirects=0)
        packet = response.json()
        record = packet["history"][0]["evidence"]["revenue"]
        assert record["accession"] == "0000104169-26-000055" and record["filed"] == "2026-03-13"
        record["filed"] = "2026-03-12"
        damaged.append(True)
        route.fulfill(response=response, json=packet)

    path = origin + "index-financials/0000104169.json"
    page.route(path, alter_wmt)
    select("WMT")
    expect(status).to_contain_text("WMT · 0000104169 withheld")
    expect(status).to_contain_text("Conflicting SEC dates")
    expect(panel).to_contain_text("331,839,000,000")
    expect(panel).not_to_contain_text("706,413,000,000")
    view.select_option("Cash conversion")
    expect(panel).to_contain_text("66,987,000,000")
    page.unroute(path, alter_wmt)
    assert damaged == [True]
    panel.get_by_role("button", name="Clear peer").click()
    view.select_option("Income")
    select("WMT")
    expect(panel).to_contain_text("706,413,000,000")
    expect(status).not_to_contain_text("withheld")
    view.select_option("TTM and EPS")
    expect(panel).to_contain_text("7,952,000,000")
    expect(panel).to_contain_text("7,446,000,000")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")


def check(browser, origin, width):
    if urlsplit(origin).hostname != "127.0.0.1" or not origin.endswith("/"):
        raise ValueError("Supply a loopback SEC archive URL")
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
    try:
        page.goto(origin, wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady === true", timeout=60000)
        exercise(page, origin)
        assert not errors, errors
        print(width, "MSFT and AAPL EPS, exclusive dates, WMT conflict and recovery passed", flush=True)
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium") or pw.chromium.executable_path)
        for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
            check(browser, sys.argv[1].rstrip("/") + "/", width)
        browser.close()
