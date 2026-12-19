"""Exercise the digest with a loopback SEC fixture or the December 19 archive."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Supply a loopback report")
archive = "--archive" in sys.argv


def fixture(route):
    response = route.fetch()
    data = response.json()
    for row in data["rows"]:
        if row["ticker"] != "AAPL":
            continue
        row["evidence"]["assets"]["accession"] = "0000320193-26-000001"
        row["period_end"] = "2026-06-30"
        row["evidence"]["assets"]["filed"] = "2026-07-29"
        receipt = dict(filed="2026-10-28", accession="0000320193-26-000002")
        fact = dict(key="assets", basis="point_in_time", value=125, unit="USD", tag="Assets",
                    start=None, end="2026-09-30", **receipt)
        row["quarterly_filing"] = dict(status="available", form="10-Q", period_end=fact["end"],
                                       facts=[fact], **receipt)
    route.fulfill(response=response, json=data)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        p = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        p.set_default_timeout(30000)
        errors = []
        p.on("pageerror", lambda error: errors.append(str(error)))
        p.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
        if not archive:
            p.route(url+"index-data/chunk-*.json", fixture)
        p.goto(url+"#desk", wait_until="domcontentloaded")
        expect(p.locator("#monitor-body button").first).to_be_visible(timeout=90000)
        panel = p.locator("#brain-filing-digest")

        def select(ticker):
            p.keyboard.press("Control+k")
            query = p.locator("#terminal-command-query")
            query.fill(ticker+" BRAIN")
            query.press("Enter")
            expect(panel.locator("summary")).to_contain_text(ticker)

        select("MSFT" if archive else "AAPL")
        panel.locator("summary").click()
        p.locator("#brain-thesis").fill("PRIVATE CHECK")
        expect(panel).not_to_contain_text("PRIVATE CHECK")
        expect(panel).to_contain_text("10 comparable" if archive else "1 comparable")
        expect(panel).to_contain_text("+21,027,000,000" if archive else "+25")
        acc = "0001193125-26-436133" if archive else "0000320193-26-000002"
        cik = "789019" if archive else "320193"
        href = f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc.replace('-', '')}/{acc}-index.htm"
        link = panel.locator("tbody tr").first.locator("a").nth(1)
        expect(link).to_have_attribute("href", href)
        expect(link).to_have_attribute("rel", "noopener noreferrer")
        panel.get_by_label("Show balances").select_option("flags")
        expect(panel.locator("tbody tr")).to_have_count(1)
        expect(panel).to_contain_text("Threshold")
        panel.get_by_label("Review threshold").select_option("50")
        expect(panel.locator("tbody tr")).to_have_count(1 if archive else 0)
        panel.get_by_label("Show balances").select_option("all")
        date = panel.get_by_label("Digest filed before")
        date.fill("2026-10-28")
        expect(panel).not_to_contain_text(acc)
        expect(panel).to_contain_text("0 comparable")
        date.fill("2026-07-29")
        expect(panel.locator("a")).to_have_count(0)
        date.fill("2026-10-29")
        expect(link).to_have_attribute("href", href)
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        select("AAPL" if archive else "MSFT")
        expect(panel).not_to_contain_text(acc)
        assert not errors, errors
        print(width, "archive" if archive else "fixture", "filing digest, flags, receipt, cutoff and switch passed")
        p.close()
    browser.close()
