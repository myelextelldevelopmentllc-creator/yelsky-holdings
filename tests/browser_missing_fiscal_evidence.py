"""Local Dec 25 SEC archive. Intercept just the MSFT financial history in memory."""
import csv
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check(browser, origin, width):
    if urlsplit(origin).hostname != "127.0.0.1" or not origin.endswith("/"):
        raise ValueError("Use a loopback archive URL")
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    page.set_default_timeout(20000)
    requests, errors = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(origin) else route.abort())

    def mutate(route):
        response = route.fetch()
        packet = response.json()
        years = packet["history"]
        assert packet["as_of"] == "2026-12-25"
        assert [y["period_end"] for y in years] == [f"{j}-06-30" for j in range(2026, 2020, -1)]
        assert years[1]["values"]["free_cash_flow"] == 71_611_000_000
        assert years[1]["evidence"]["capex"]["accession"] == "0001193125-26-323660"
        requests.append(route.request.url)
        # Contradictions and omissions are confined to the local copy.
        del years[1]["evidence"]
        years[2]["evidence"] = None
        years[3]["values"]["capex"] += 2
        del years[4]["evidence"]["capex"]
        route.fulfill(response=response, json=packet)

    def download(key):
        page.locator("#terminal-financial-metric").select_option(key, force=True)
        expect(page.locator("#gp-source")).to_contain_text(key)
        with page.expect_download() as handle:
            page.locator("#gp-output").click()
        with handle.value.path().open(encoding="utf-8-sig", newline="") as stream:
            return [(r["label"], float(r["value"])) for r in csv.DictReader(stream)]

    try:
        page.route(origin + "index-financials/0000789019.json", mutate)
        page.goto(origin, wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady === true", timeout=60000)
        page.keyboard.press("Control+k")
        query = page.locator("#terminal-command-query")
        query.fill("MSFT US Equity GP <GO>")
        query.press("Enter")
        rows = page.locator("#gp-history tbody tr")
        expect(rows).to_have_count(5)
        assert requests
        assert rows.nth(1).locator("td").all_inner_texts() == ["2025-06-30"] + ["—"] * 6
        assert rows.nth(2).locator("td").all_inner_texts() == ["2024-06-30"] + ["—"] * 6
        expect(rows.nth(3).locator("td").last).to_have_text("—")
        expect(rows.nth(4).locator("td").last).to_have_text("—")
        assert rows.nth(3).locator("td").nth(5).inner_text() != "—"
        assert rows.nth(4).locator("td").nth(5).inner_text() == "—"
        assert download("free_cash_flow") == [
            ("2021-06-30", 56_118_000_000), ("2026-06-30", 66_987_000_000)]
        assert download("capex") == [
            ("2021-06-30", 20_622_000_000), ("2023-06-30", 28_107_000_002), ("2026-06-30", 115_948_000_000)]
        assert download("revenue") == [
            ("2021-06-30", 168_088_000_000), ("2022-06-30", 198_270_000_000),
            ("2023-06-30", 211_915_000_000), ("2026-06-30", 331_839_000_000)]
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        assert not errors, errors
        print(width, "MSFT fiscal history, missing receipts and three CSV exports passed", flush=True)
    finally:
        page.close()


if __name__ == "__main__":
    base = sys.argv[1].rstrip("/") + "/"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium") or pw.chromium.executable_path)
        for width in (320, 1440):
            check(browser, base, width)
        browser.close()
