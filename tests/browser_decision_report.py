"""Loopback-only issuer report checks, including an optional archived public build."""
import csv
import shutil
import sys
from urllib.parse import urlsplit

from openpyxl import load_workbook
from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Local report only")
archive = "--archive" in sys.argv


def receipts(route):
    response = route.fetch()
    data = response.json()
    row = data["rows"][0]
    for proof in row["evidence"].values():
        proof["accession"] = "0000320193-26-000001"
    row["event_evidence"] = [
        dict(form="S-4/A", filing_date="2026-11-05", accession="0000320193-26-000002"),
        dict(form="425", filing_date="2026-11-17", accession="0000320193-26-000003"),
    ]
    route.fulfill(response=response, json=data)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440, 390):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
        if not archive:
            page.route(url + "index-data/chunk-*.json", receipts)
        page.goto(url + "#brain")
        panel = page.locator("#decision-report")
        expect(panel).to_be_visible(timeout=60000)
        search = panel.get_by_label("Search SEC reports")
        search.fill("MSFT" if archive else "AAPL")
        search.press("Enter")
        article = panel.locator("article")
        cik = "0000789019" if archive else "0000320193"
        expect(article).to_contain_text("CIK " + cik)
        expect(article).to_contain_text("Revenue")
        expect(article).to_contain_text("7,426,194,552" if archive else "Amendment")
        expect(article).not_to_contain_text("0000320193-26-000003")
        link = article.locator("tr").filter(has_text="Common outstanding").locator("a")
        accession = "0001193125-26-436133" if archive else "0000320193-26-000001"
        expected = f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{accession.replace('-', '')}/{accession}-index.htm"
        expect(link).to_have_attribute("href", expected)
        # Measure while a populated article with its full snapshot identity is visible.
        note = article.locator(".val-note").filter(has_text="Snapshot").first
        expect(note).to_be_visible()
        assert note.evaluate("n => n.scrollWidth <= n.clientWidth + 1")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.locator("#brain-thesis").fill("DO NOT EXPORT")
        with page.expect_download() as download:
            panel.get_by_text("Report CSV", exact=True).click()
        text = download.value.path().read_text()
        assert "DO NOT EXPORT" not in text and expected in text
        assert any("Revenue" in record for record in csv.reader(text.splitlines()))
        with page.expect_download() as download:
            panel.get_by_text("Annual XLSX", exact=True).click()
        with download.value.path().open("rb") as handle:
            workbook = load_workbook(handle)
        records = list(workbook.active.values)[6:]
        assert all(row[2] == "USD" and row[7].startswith("https://www.sec.gov/") for row in records)
        assert any(row[0] == "Revenue" and isinstance(row[1], (int, float)) for row in records)
        assert "DO NOT EXPORT" not in str(records)
        page.evaluate("""() => {
          const openWindow = window.open;
          window.open = (...args) => {
            const w = openWindow(...args);
            w.print = () => {w.document.body.dataset.printed = 'yes'};
            return w;
          };
        }""")
        with page.expect_popup() as popup:
            panel.get_by_text("Print report / PDF", exact=True).click()
        output = popup.value.locator("body")
        expect(output).to_have_attribute("data-printed", "yes")
        expect(output).to_contain_text(accession)
        expect(output).not_to_contain_text("DO NOT EXPORT")
        assert popup.value.pdf().startswith(b"%PDF")
        popup.value.close()
        if archive:
            search.fill("AAPL")
            panel.get_by_text("Open issuer report", exact=True).click()
            expect(article).to_contain_text("0000320193")
            expect(article).not_to_contain_text(accession)
        search.fill("zzzzzzzzz")
        expect(panel.get_by_text("Open issuer report", exact=True)).to_be_disabled()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        print(width, "archive" if archive else "fixture", "report, receipts, issuer selection and exports passed")
        page.close()
    browser.close()
