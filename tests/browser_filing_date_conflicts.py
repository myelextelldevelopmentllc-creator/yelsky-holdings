"""Check filing dates against the local fixture or a private Dec 25 comparison."""
import csv
import io
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
assert urlsplit(url).hostname == "127.0.0.1"
archive = "--archive-dec25" in sys.argv
ticker, peer = ("MSFT", "AAPL") if archive else ("AAPL", "MSFT")
filing = "0001193125-26-436133" if archive else "0000320193-26-000001"
annual = "0001193125-26-323660" if archive else "0000320193-26-900001"
closing = "2026-06-30" if archive else "2026-09-30"
rewind = "2026-07-02" if archive else "2026-10-11"
# Only intercept the target directory chunk. A full 5,804-row pass through
# Python route.fetch for every chunk changes the startup timing.
path = "**/index-data/chunk-0011.json*" if archive else "**/index-data/chunk-0000.json*"
early = "2026-07-01" if archive else "2026-10-10"


def changed(route):
    response = route.fetch(timeout=60000)
    data = response.json()
    for row in data["rows"]:
        if row["ticker"] == ticker:
            for key in ("operating_income", "revenue"):
                assert row["evidence"][key]["accession"] == annual
                row["evidence"][key]["filed"] = early
    route.fulfill(response=response, json=data)


def exported(page):
    with page.expect_download() as dl:
        page.locator("#monitor-export").click()
    data = dl.value.path().read_bytes().decode("utf-8-sig")
    return next(r for r in csv.DictReader(io.StringIO(data)) if r["ticker"] == ticker)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 390, 320, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.route(path, changed)
        page.goto(url, wait_until="domcontentloaded", timeout=90000)
        search = page.locator("#monitor-search")
        search.fill(ticker, timeout=120000)
        row = exported(page)
        assert row["revenue_usd"] == row["net_income_usd"] == row["free_cash_flow_usd"] == ""
        assert row["reported_shares"] == ("7426194552" if archive else "100")
        assert row["share_filing"].endswith(filing+"-index.htm")
        page.locator("#monitor-body button").first.click()
        expect(page.locator("#terminal-selected")).to_contain_text(ticker)
        expect(page.locator("#terminal-filing")).to_contain_text(row["filed"])
        panel = page.locator("#issuer-accounts")
        panel.locator("summary").first.click()
        expect(panel).to_contain_text("SEC history", timeout=30000)
        expect(panel.locator('a[href*="'+annual+'"]')).to_have_count(0)
        panel.get_by_label("Filings before").fill(rewind)
        expect(panel).not_to_contain_text(closing)
        expect(panel.locator('a[href*="'+annual+'"]')).to_have_count(0)
        page.goto(url+"#monitor")
        search.fill(peer)
        page.locator("#monitor-body button").first.click()
        expect(page.locator("#terminal-selected")).to_contain_text(peer)
        expect(page.locator('#terminal-filing a[href*="'+filing+'"]')).to_have_count(0)
        page.unroute(path, changed)
        page.goto(url, wait_until="domcontentloaded", timeout=90000)
        page.reload(wait_until="domcontentloaded", timeout=90000)
        search.fill(ticker, timeout=120000)
        restored = exported(page)
        assert restored["revenue_usd"] == ("331839000000" if archive else "120")
        assert restored["share_filing"] == row["share_filing"]
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors, errors
        print(width, "conflict held, CSV, independent shares, rewind, peer and clean retry passed", flush=True)
        page.close()
    browser.close()
