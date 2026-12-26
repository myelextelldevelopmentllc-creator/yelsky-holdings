"""Direct calls and user interactions on the loopback SEC-only report."""
import json
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def verify(browser, width, url, archived=False):
    page = browser.new_page(viewport={"width": width, "height": 900}, service_workers="block")
    errors, outgoing = [], []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
    if not archived:
        def conflict(route):
            response = route.fetch()
            data = response.json()
            first, alias = data["rows"]
            assert first["ticker"] == "AAPL"
            # Leave the row count intact and change one issuer-level observation.
            alias.update(cik=first["cik"],period_end=first["period_end"],evidence=first["evidence"],
                         period_starts=first["period_starts"],metrics=dict(first["metrics"], revenue=999))
            route.fulfill(response=response, json=data)
        page.route(url + "index-data/chunk-*.json", conflict)
    page.goto(url + "#brain", wait_until="domcontentloaded")
    page.wait_for_function("window.yelskyReportReady")
    screen = page.locator("#research-screen")
    expect(screen).to_be_visible(timeout=60000)
    page.locator("#brain-query").fill("Private research marker")
    page.on("request", lambda request: outgoing.append(request.url))
    cik = "789019" if archived else "320193"
    check = page.evaluate("""cik => {
        const api = window.YelskySEC, item = api.inspect(cik, 'revenue');
        if (item.fact) item.fact.value = -1;
        return [api.inspect(cik, 'revenue'), api.annual(cik, 'operating_income'), api.count,
                api.invalidIdentifiers, Object.isFrozen(api), api.annual(cik, 'revenue')];
    }""", cik)
    assert "Private research marker" not in json.dumps(check)
    assert check[3:5] == [0, True]
    field = screen.get_by_label("Annual SEC screen")
    if archived:
        assert check[2] == 4464
        assert check[0]["fact"] == check[5]
        assert check[5]["value"] == 331839000000 and check[1]["value"] == 155237000000
        assert check[5]["period"] == "2026-06-30" and check[5]["filed"] == "2026-07-29"
        assert check[5]["start"] is None  # Historical snapshot has no retained fiscal starts.
        field.fill("Find companies with revenue at least $331839000000 and operating income at least $155237000000")
        field.press("Enter")
        screen.get_by_role("button", name="Plan · MSFT").first.click()
        expect(screen).to_contain_text("Start unknown")
        expect(screen.locator("a").first).to_have_attribute("href",
            "https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/0001193125-26-323660-index.htm")
    else:
        assert check[0] == {"status": "conflict", "fact": None} and check[5] is None
        assert check[1]["start"] == "2025-10-01" and check[1]["value"] == 20
        field.fill("Find companies with revenue at least $1")
        field.press("Enter")
        expect(screen).to_contain_text("1 conflicting listings")
        expect(screen.locator("a")).to_have_count(0)
    field.fill("Find companies with private notes")
    field.press("Enter")
    expect(screen).to_contain_text("Screen unavailable")
    expect(screen.locator("a")).to_have_count(0)
    assert not errors and not outgoing, (errors, outgoing)
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    print(width, "Dec25 SEC" if archived else "conflicting listing",
          "API, public questions, exclusions, links and isolation passed", flush=True)
    page.close()


if __name__ == "__main__":
    origin = sys.argv[1].rstrip("/") + "/"
    if urlsplit(origin).hostname != "127.0.0.1":
        raise SystemExit("Use a local report")
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=shutil.which("chromium"))
        for size in (1280, 1440, 1920, 2560, 3440, 320, 390):
            verify(chromium, size, origin, "--archive-dec25" in sys.argv)
        chromium.close()
