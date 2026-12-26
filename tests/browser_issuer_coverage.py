"""Run on the local browser_financials.py fixture. All report mutations are tab-local."""
import csv
from pathlib import Path
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check(browser, url, width, height, out, before):
    page = browser.new_page(viewport={"width": width, "height": height}, service_workers="block")
    page.set_default_timeout(8000)
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url+"#data")
    expect(page.locator("#data-health")).to_contain_text("Screening coverage")
    if out:
        page.evaluate("""()=>{
          const label=document.createElement('div');
          label.textContent="SYNTHETIC FIXTURE / COVERAGE";
          label.style.cssText="position:fixed;bottom:0;right:0;background:#242429;color:#C4A36C;"
            +"padding:3px 8px;font:12px monospace;pointer-events:none;z-index:9999";
          document.body.append(label);
        }""")
        page.screenshot(path=out/f"coverage-{width}.png")
    if before:
        assert not errors, errors
        page.close()
        return
    panel = page.locator("#issuer-coverage")
    expect(panel).to_be_visible()
    rows = panel.locator("tbody tr")
    expect(rows).to_have_count(2)
    expect(rows.first).to_contain_text("5/5")
    expect(rows.last).to_contain_text("0/5")
    expect(rows.last).to_contain_text("Operating cash flow")
    expect(panel.locator("a")).to_have_count(1)
    expect(panel.locator("a")).to_have_attribute("href", "https://www.sec.gov/Archives/edgar/data/"
        "320193/000032019326000001/0000320193-26-000001-index.htm")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    search = panel.get_by_role("searchbox")
    scope = panel.get_by_role("combobox")
    search.fill("0000320193")
    expect(rows).to_have_count(1)
    scope.select_option(index=3)
    expect(rows).to_have_count(0)
    expect(panel.get_by_text("Export coverage")).to_be_disabled()
    search.fill("")
    expect(rows).to_have_count(1)
    expect(rows.first).to_contain_text("MSFT")
    with page.expect_download() as download:
        panel.get_by_text("Export coverage").click()
    with open(download.value.path(), encoding="utf-8-sig") as stream:
        data = list(csv.DictReader(stream))
    assert len(data) == 1 and data[0]["CIK"] == "0000789019"
    assert data[0]["shares_filed"] == data[0]["share_filing_url"] == ""
    assert data[0]["revenue"] == "unavailable"
    scope.select_option(index=0)
    panel.get_by_text("AAPL", exact=True).click()
    expect(page.locator("#terminal-filing")).to_contain_text("2026-10-20")
    chunk_url = url+"index-data/chunk-0000.json"
    chunk = page.request.get(chunk_url).json()
    row = chunk["rows"][0]
    row["metrics"]["revenue"] = 0
    # First damage only the displayed amount. The dated, bound source
    # still reports 120 so coverage must exclude the purported zero.
    assert row["evidence"]["revenue"]["value"] == 120
    page.route(chunk_url, lambda route: route.fulfill(json=chunk))
    page.goto(url+"#data")
    page.reload()
    expect(rows.first).to_contain_text("4/5")
    expect(rows.first).to_contain_text("Revenue")
    expect(rows.first).not_to_contain_text("Operating income")
    with page.expect_download() as damaged:
        panel.get_by_text("Export coverage").click()
    with open(damaged.value.path(), encoding="utf-8-sig") as stream:
        report = list(csv.DictReader(stream))
    assert report[0]["revenue"] == "unavailable" and report[0]["operating_income"] == "reported"

    # One accession cannot have two filing dates. Even an otherwise
    # eligible, source-bound zero from this accession must be withheld.
    row["evidence"]["revenue"]["value"] = 0
    row["evidence"]["operating_income"]["filed"] = "2026-11-17"
    page.reload()
    expect(rows.first).to_contain_text("0/5")
    with page.expect_download() as conflict:
        panel.get_by_text("Export coverage").click()
    with open(conflict.value.path(), encoding="utf-8-sig") as stream:
        report = list(csv.DictReader(stream))
    assert all(report[0][k] == "unavailable" for k in
               ["revenue", "operating_income", "net_income", "operating_cash", "capex"])

    # Only the later filing is excluded when its accession is distinct.
    row["evidence"]["operating_income"]["accession"] = "0000320193-26-900099"
    row["reported_shares"]["filing_url"] = "https://example.invalid"
    row["quarterly_filing"] = dict(status="available", form="10-Q", accession="0000320193-26-000002",
                                    period_end="2026-09-30", filed="2026-11-12")
    chunk["rows"][1] = dict(row, ticker="SECOND")
    page.reload()
    expect(rows).to_have_count(1)
    expect(rows.first).to_contain_text("4/5")
    expect(rows.first).to_contain_text("Operating income")
    expect(rows.first).not_to_contain_text("Revenue")
    with page.expect_download() as zero:
        panel.get_by_text("Export coverage").click()
    with open(zero.value.path(), encoding="utf-8-sig") as stream:
        report = list(csv.DictReader(stream))
    assert len(report) == 1 and report[0]["tickers"] == "AAPL, SECOND"
    assert report[0]["revenue"] == "reported" and report[0]["operating_income"] == "unavailable"
    # Missing identity and no SEC source cannot establish this quarterly filing.
    expect(rows.first).not_to_contain_text("2026-11-12")
    for listing in chunk["rows"]:
        listing["quarterly_filing"]["cik"] = listing["cik"]
    page.reload()
    expect(rows.first).to_contain_text("2026-11-12")
    with page.expect_download() as monitor:
        page.locator("#monitor-export").evaluate("button => button.click()")
    with open(monitor.value.path(), encoding="utf-8-sig") as stream:
        exported = list(csv.DictReader(stream))
    assert len(exported) == 2
    assert all(r["reported_shares"] and not r["share_filing"] for r in exported)
    expect(panel.locator("a")).to_have_count(0)
    scope.select_option(index=4)
    expect(rows).to_have_count(1)
    expect(rows.first).to_contain_text("No valid link")
    scope.select_option(index=5)
    search.fill("second")
    expect(rows).to_have_count(1)
    expect(rows.first).to_contain_text("SECOND")
    row["reported_shares"]["filing_url"] = ("https://www.sec.gov/Archives/edgar/data/"
        "320193/000032019326000001/0000320193-26-000001-index.htm")
    row["quarterly_filing"]["source_url"] = ("https://www.sec.gov/Archives/edgar/data/"
        "320193/000032019326000002/0000320193-26-000002-index.html")
    row["reported_shares"]["shares_filed"] = "2026-11-17"
    row["quarterly_filing"]["filed"] = "2026-11-17"
    page.reload()
    expect(rows).to_have_count(1)
    expect(rows.first).not_to_contain_text("2026-11-17")
    scope.select_option(index=3)
    expect(rows).to_have_count(1)
    panel.get_by_text("SECOND", exact=True).click()
    filing = page.locator("#terminal-filing")
    expect(filing).to_contain_text("SECOND")
    expect(filing.locator(":scope > section").first.locator("a")).to_have_count(0)
    # The separate, earlier EPS note remains eligible for this CIK.
    hrefs=filing.locator("a").evaluate_all("links=>links.map(a=>a.href)")
    note="https://www.sec.gov/Archives/edgar/data/320193/000032019326000020/"
    assert set(hrefs)=={note+"aapl-20260627.htm",note+"0000320193-26-000020-index.htm"}
    # The panel now states its exclusive bound. No observation at that
    # boundary or corresponding receipt can appear beneath the heading.
    text = filing.inner_text()
    assert text.count("Filed before 2026-11-17") == text.count("2026-11-17") == 1
    assert "0000320193-26-000001" not in text and "0000320193-26-000002" not in text
    expect(page.locator("#monitor-body")).not_to_contain_text("2026-11-17")
    with page.expect_download() as download:
        page.locator("#monitor-export").evaluate("button => button.click()")
    with open(download.value.path(), encoding="utf-8-sig") as stream:
        export = list(csv.DictReader(stream))
        assert len(export) == 2
        for item in export:
            assert all(item[key] == "" for key in ("10q_filed", "reported_shares", "observed", "filed", "share_filing"))
    assert not errors, errors
    print(width, "coverage counts, filtered CSV, detail, eligibility, zeros and issuer grouping passed")
    page.close()


if __name__ == "__main__":
    url = sys.argv[1].rstrip("/") + "/"
    if urlsplit(url).hostname != "127.0.0.1":
        raise SystemExit("Run against the loopback SEC fixture.")
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else None
    if out:
        out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        for size in [(1440,900),(320,900),(390,900),(1280,800),(1920,1080),(2560,1440),(3440,1440)]:
            check(browser, url, *size, out, "--before" in sys.argv)
        browser.close()
