"""Public SEC question and manual review plan, local fixture or archived report only."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use a local report")
archive = "--archive" in sys.argv


def receipts(route):
    response = route.fetch()
    data = response.json()
    row = data["rows"][0]
    assert row["ticker"] == "AAPL"
    row["evidence"]["revenue"]["accession"] = "0000320193-26-000001"
    route.fulfill(response=response, json=data)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    if archive:
        client = pw.request.new_context()
        manifest = client.get(url + "refresh.json", max_redirects=0).json()
        client.dispose()
        count = manifest["sec_issuers"]
        assert type(count) is int and count > 0
        reference = {"2026-12-19": 4471, "2026-12-25": 4464}
        assert count == reference.get(manifest["as_of"], count)
    for width in (1280, 1440, 1920, 2560, 3440):
        p = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        errors, requests = [], []
        p.on("pageerror", lambda err: errors.append(str(err)))
        p.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
        if not archive:
            p.route(url + "index-data/chunk-*.json", receipts)
        p.goto(url + "#brain")
        panel = p.locator("#research-screen")
        expect(panel).to_be_visible(timeout=60000)
        p.locator("#brain-query").fill("Private marker")
        p.on("request", lambda req: requests.append(req.url))
        query = panel.get_by_label("Annual SEC screen")
        criteria = "Which companies have revenue at least $300 billion?" if archive else "Show companies with revenue at least $120"
        query.fill(criteria)
        query.press("Enter")
        expect(panel).to_contain_text("issuers match")
        if archive:
            expect(panel).to_contain_text(f"of {count} issuers")
            expect(panel).to_contain_text("300,000,000,000 USD")
            query.fill("Find companies with revenue at least $331839000000 and revenue at most $331839000000")
            query.press("Enter")
            expect(panel).to_contain_text("Screen unavailable")
            query.fill("Find companies with revenue at least $331839000000 and operating income at least $155237000000")
            query.press("Enter")
        else:
            expect(panel).to_contain_text("1 of 2 issuers")
            expect(panel).to_contain_text("1 missing eligible receipts")
        plan = panel.get_by_role("button", name="Plan · " + ("MSFT" if archive else "AAPL"))
        plan.first.click()
        expect(panel).to_contain_text("CIK " + ("0000789019" if archive else "0000320193"))
        expect(panel).not_to_contain_text("Private marker")
        link = panel.locator("a").first
        source = ("789019/000119312526323660/0001193125-26-323660" if archive else
                  "320193/000032019326000001/0000320193-26-000001")
        expect(link).to_have_attribute("href", "https://www.sec.gov/Archives/edgar/data/" + source + "-index.htm")
        expect(link).to_have_attribute("rel", "noopener noreferrer")
        panel.get_by_role("checkbox").first.check()
        expect(panel).to_contain_text("1 / " + ("3" if archive else "2") + " manual checks")
        panel.get_by_text("Close plan").click()
        expect(panel.locator("a")).to_have_count(0)
        plan.first.click()
        expect(panel.get_by_role("checkbox").first).not_to_be_checked()
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        query.fill("Show companies with revenue at least $1 or any private facts")
        expect(panel.locator("table")).to_have_count(0)
        query.press("Enter")
        expect(panel).to_contain_text("Screen unavailable")
        expect(panel.locator("a")).to_have_count(0)
        panel.get_by_text("Run example").click()
        expect(panel).to_contain_text("1,000,000,000 USD")
        if archive:
            panel.get_by_text("Next issuers").click()
            expect(panel).to_contain_text("11–20")
            panel.get_by_text("Previous issuers").click()
            expect(panel).to_contain_text("1–10")
        panel.get_by_text("Clear screen").click()
        expect(query).to_have_value("")
        expect(panel.locator("table")).to_have_count(0)
        expect(p.locator("#brain-query")).to_have_value("Private marker")
        assert p.evaluate("q=>![...Object.values(localStorage),...Object.values(sessionStorage)].some(v=>v.includes(q))", criteria)
        assert not requests, requests
        assert not errors, errors
        print(width, "archive" if archive else "fixture", "screen, sources, plan, reset and isolation passed")
        p.close()
    browser.close()
