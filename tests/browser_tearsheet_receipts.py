"""Exercise unmodified and altered public SEC receipts on a loopback site."""
import csv
import io
import shutil
import sys
from urllib.parse import urlsplit

from openpyxl import load_workbook
from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Loopback only")
archived = "--archive" in sys.argv


def change_one_receipt(route):
    response = route.fetch()
    package = response.json()
    for row in package["rows"]:
        if row["ticker"] == "AAPL":
            row["evidence"]["revenue"]["cik"] = "0000789019"
    route.fulfill(response=response, json=package)


def load(page, altered):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
    if altered:
        page.route(url + "index-data/chunk-*.json", change_one_receipt)
    page.goto(url + "#brain")
    panel = page.locator("#decision-report")
    search = panel.get_by_label("Search SEC reports")
    expect(search).to_be_visible(timeout=180000 if archived else 60000)
    return errors


def check(page, altered, errors):
    panel = page.locator("#decision-report")
    search = panel.get_by_label("Search SEC reports")
    search.fill("320193")
    search.press("Enter")
    article = panel.locator("article")
    expect(article).to_contain_text("CIK 0000320193")
    revenue = article.get_by_role("cell", name="Revenue", exact=True)
    expect(revenue).to_have_count(0 if altered else 1)
    expect(article).to_contain_text("Net income")
    page.locator("#brain-thesis").fill("Private research marker")
    with page.expect_download() as download:
        panel.get_by_text("Report CSV", exact=True).click()
    text = download.value.path().read_text()
    assert "Private research marker" not in text
    csv_rows = [r for r in csv.reader(io.StringIO(text)) if len(r) == 12 and r[2] == "USD"]
    with page.expect_download() as export:
        panel.get_by_text("Annual XLSX", exact=True).click()
    with export.value.path().open("rb") as handle:
        book = load_workbook(handle)
    records = list(book.active.values)[6:]
    assert len(records) == len(csv_rows) > 0
    for line, cells in zip(csv_rows, records):
        assert line[0] == cells[0] and float(line[1]) == cells[1]
        assert line[2:] == list(cells[2:])
        assert cells[7].startswith("https://www.sec.gov/Archives/edgar/data/320193/")
        assert cells[7].endswith("/" + cells[6] + "-index.htm")
    assert any(r[0] == "Revenue" for r in csv_rows) == (not altered)
    search.fill("unmatched-company-xx")
    expect(panel.get_by_text("Open issuer report", exact=True)).to_be_disabled()
    expect(panel.locator("article, a")).to_have_count(0)
    # A linked company redraw previously reactivated the stale report even
    # while a user was looking for someone else.
    for route in ("terminal", "brain"):
        page.evaluate("(route) => location.hash = route", route)
        page.locator(f'[data-route="{route}"][aria-current="page"]').wait_for(state="attached")
    expect(search).to_have_value("unmatched-company-xx")
    expect(panel.locator("article, a")).to_have_count(0)
    expect(panel.get_by_text("Report XLSX", exact=True)).to_have_count(0)
    search.fill("AAPL")
    search.press("Enter")
    expect(article).to_contain_text("CIK 0000320193")
    if archived:
        search.fill("789019")
        search.press("Enter")
        expect(article).to_contain_text("7,426,194,552")
        expect(article.locator('a[href*="data/320193/"]')).to_have_count(0)
        expect(article.locator("tr").filter(has_text="Common outstanding").locator("a")).to_have_attribute(
            "href", "https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm")
        with page.expect_download() as complete:
            panel.get_by_text("Report XLSX", exact=True).click()
        with complete.value.path().open("rb") as handle:
            full = load_workbook(handle)
        assert full.sheetnames == ["SEC receipts", "Filing review"]
        facts = list(full["SEC receipts"].values)[6:]
        shares = [r for r in facts if r[0] == "Common outstanding"]
        assert len(shares) == 1
        assert shares[0][1:7] == (7426194552, "Shares", "2026-10-22", "2026-10-28",
                                 "Issuer count", "0001193125-26-436133")
        assert shares[0][7] == article.locator("tr").filter(has_text="Common outstanding").locator("a").get_attribute("href")
        events = list(full["Filing review"].values)[6:]
        assert any(e[0] == "2026-10-28" and e[1] == "10-Q" and "2026-09-30" in e[2] and
                   e[3] == shares[0][6] for e in events)
        assert "Private research marker" not in str(facts + events)
        search.fill("8504")
        search.press("Enter")
        expect(article).to_contain_text("CIK 0000008504")
    assert not errors, errors


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for altered in (False, True):
        page = browser.new_page(viewport={"width": 1280, "height": 960}, service_workers="block")
        errors = load(page, altered)
        for width in (1280, 1440, 1920, 2560, 3440, 320, 390):
            page.set_viewport_size({"width": width, "height": 960})
            check(page, altered, errors)
            print(width, "altered" if altered else "original", "issuer and export parity passed", flush=True)
        page.close()
    browser.close()
