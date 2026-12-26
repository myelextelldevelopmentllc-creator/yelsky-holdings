"""Cited scope comparisons and removal on cutoff changes. Loopback only."""
import csv
import io
import re
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
assert urlsplit(url).hostname == "127.0.0.1"
chemed = "--chemed" in sys.argv
original = "--archive-dec25" in sys.argv


def conflict(route):
    response = route.fetch()
    data = response.json()
    prior = data["history"][1]
    start, end = "2024-10-01", "2025-09-30"
    selected = dict(cik=data["cik"], taxonomy="us-gaap", tag="Revenues", unit="USD",
                    start=start, end=end, filed="2026-11-01", form="10-K",
                    accession="0000320193-26-900001", value=100)
    prior["values"]["revenue"] = 100
    prior["period_starts"]["revenue"] = start
    prior["evidence"]["revenue"] = {k: selected[k] for k in ("filed", "tag", "accession")}
    alt = dict(selected, value=40, tag="SalesRevenueNet", filed="2025-11-01", accession="0000320193-25-900001")
    prior["revenue_review"] = dict(status="aligned", reason="comparative_edition",
                                   observations=[selected, alt, dict(alt, cik="0000789019")])
    route.fulfill(response=response, json=data)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 390, 320, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 980}, service_workers="block")
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        if not chemed and not original:
            page.route(url+"index-financials/0000320193.json", conflict)
        if original:
            page.goto(url+"#models", wait_until="domcontentloaded")
            search = page.get_by_label("Find company for financial model")
            expect(search).to_be_visible(timeout=120000)
            search.fill("CHE")
            model = page.get_by_label("Select company for financial model")
            item = model.locator("option").filter(has_text=re.compile("^CHE · ")).first
            model.select_option(value=item.get_attribute("value"))
            panel = page.locator("#financial-model-panel")
            expect(panel).to_contain_text("Revenue growth needs an analyst assumption")
            expect(panel.locator(".val-kpi").filter(has_text="enterprise").locator("strong")).to_have_text("—")
            page.get_by_role("tab", name="Assumptions & forecast", exact=True).click()
            growth = page.get_by_label("Revenue growth (%)", exact=True)
            expect(growth).to_have_value("")
            growth.fill("4")
            expect(panel).not_to_contain_text("Revenue growth needs an analyst assumption")
        else:
            ticker, cik = ("CHE", "0000019584") if chemed else ("AAPL", "0000320193")
            before, earlier = ("2026-02-27", "2023-02-27") if chemed else ("2026-11-01", "2025-11-01")
            accession = "0001562762-26-000020" if chemed else "0000320193-26-900001"
            page.goto(url, wait_until="domcontentloaded")
            page.locator("#monitor-search").fill(ticker)
            page.locator("#monitor-body button").first.click()
            accounts = page.locator("#issuer-accounts")
            accounts.locator("summary").first.click()
            scope = accounts.locator(".sales-comparisons")
            scope.locator("summary").click(timeout=30000)
            expect(scope).to_contain_text("2,431,287,000" if chemed else "100")
            expect(scope).to_contain_text("1,530,978,000" if chemed else "40")
            expect(scope).to_contain_text("Selected comparative" if chemed else "Source only")
            expect(scope.locator("a").first).to_have_attribute(
                "href", f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{accession.replace('-', '')}/{accession}-index.htm")
            with page.expect_download() as dl:
                scope.get_by_text("Export revenue evidence", exact=True).click()
            rows = list(csv.DictReader(io.StringIO(dl.value.path().read_bytes().decode("utf-8-sig"))))
            assert len(rows) == scope.locator("a").count() >= 2
            assert all(r["CIK"] == cik and r["Unit"] == "USD" and r["Filed"] < r["Filed before"] for r in rows)
            assert rows[0]["Value"] == ("2431287000" if chemed else "100")
            cutoff = accounts.get_by_label("Filings before")
            cutoff.fill(before)
            scope.locator("summary").click()
            expect(scope.locator('a[href*="'+accession+'"]')).to_have_count(0)
            expect(scope).not_to_contain_text(accession)
            cutoff.fill(earlier)
            expect(scope).to_have_count(0)
            expect(accounts.get_by_text("Export revenue evidence", exact=True)).to_have_count(0)
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "growth hold" if original else "revenue receipts, CSV and rewind", "passed", flush=True)
        page.close()
    browser.close()
