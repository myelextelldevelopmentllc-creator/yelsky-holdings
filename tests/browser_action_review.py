"""Restructuring candidates in Models. Only the synthetic run injects filings."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Loopback required.")
archive = "--archive" in sys.argv
cik = "0002111542" if archive else "0000320193"
accession = "0001213900-26-129801" if archive else "0000320193-26-000005"
filed = "2026-12-15" if archive else "2026-11-15"
archive_counts = {
    "2026-12-19": "229 issuers · 834 candidate filings",
    "2026-12-25": "227 issuers · 815 candidate filings",
}


def fixture(route):
    response = route.fetch()
    packet = response.json()
    row = next(r for r in packet["rows"] if r["ticker"] == "AAPL")
    row["event_evidence"] = [
        dict(form="S-4/A", filing_date=filed, accession=accession, primary_document="sample.htm"),
        dict(form="S-4", filing_date="2026-10-25", accession="0000320193-26-000003"),
        dict(form="8-K", filing_date="2026-11-01", accession="0000320193-26-000004"),
    ]
    route.fulfill(response=response, json=packet)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        errors, sent = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        if not archive:
            page.route(url+"index-data/*.json", fixture)
        page.goto(url+"#models", wait_until="domcontentloaded")
        page.get_by_role("button", name="Open model", exact=True).first.click()
        page.get_by_role("tab", name="Three-statement model", exact=True).click()
        panel = page.locator("#action-review")
        page.on("request", lambda r: sent.append(r.url))
        panel.locator("summary").click()
        expect(panel.locator('input[type="file"]')).to_have_count(0)
        status = panel.get_by_role("status")
        before = panel.get_by_label("Action filings before")
        field = panel.get_by_label("Review issuer")
        inspect = panel.get_by_role("button", name=cik, exact=True)
        if archive:
            edition = before.input_value()
            if edition not in archive_counts or before.get_attribute("max") != edition:
                raise AssertionError(f"Unverified restructuring archive cutoff {edition}")
            expect(status).to_contain_text(archive_counts[edition])
            panel.get_by_text("Next candidates").click()
            expect(panel).to_contain_text("11–20")
            if edition == "2026-12-25":
                field.fill(str(int(cik)))
                inspect.click()
                expect(panel.locator("a")).to_have_attribute("href",
                    "https://www.sec.gov/Archives/edgar/data/2111542/000121390026132502/0001213900-26-132502-index.htm")
                expect(panel).to_contain_text("ea0307637-06.htm")
                panel.get_by_label("Compare filing").select_option(value="0001213900-26-123321")
                expect(panel).to_contain_text("29 calendar days apart")
                # Return to the original pair without the December 22 and 23 filings.
                before.fill("2026-12-16")
                expect(panel.locator("a")).to_have_count(0)
        field.fill(str(int(cik)))
        panel.get_by_label("Evidence filter").select_option("amended")
        expect(status).to_contain_text("1 issuer ·")
        inspect.click()
        expect(panel).not_to_contain_text("0001213900-26-132502")
        expected = f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{accession.replace('-', '')}/{accession}-index.htm"
        expect(panel.locator("a")).to_have_attribute("href", expected)
        expect(panel.locator("a")).to_have_attribute("rel", "noopener noreferrer")
        expect(panel).to_contain_text("1 earlier S-4 filing retained")
        expect(panel).to_contain_text("ea0307637-04.htm" if archive else "sample.htm")
        compare = panel.get_by_label("Compare filing")
        compare.select_option(value="0001213900-26-123321" if archive else "0000320193-26-000003")
        expect(panel.locator("a")).to_have_count(2)
        expect(panel).to_contain_text("21 calendar days apart")
        expect(panel).to_contain_text("completion are unconfirmed")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        before.fill(filed)
        expect(panel.locator("a")).to_have_count(0)
        expect(status).to_contain_text("0 issuers")
        panel.get_by_label("Evidence filter").select_option("all")
        inspect.click()
        expect(panel).not_to_contain_text(accession)
        expect(panel.locator("a")).to_have_count(1)
        before.fill("2099-01-01")
        expect(panel.locator("table")).to_have_count(0)
        expect(status).to_contain_text("valid filing cutoff")
        panel.get_by_text("Reset review").click()
        expect(field).to_have_value("")
        field.fill("NO_SUCH_TICKER")
        expect(panel.locator("table")).to_have_count(0)
        assert not errors, errors
        assert not sent, sent
        print(width, "archive" if archive else "fixture", "filings, comparison, cutoff and isolation passed", flush=True)
        page.close()
    browser.close()
