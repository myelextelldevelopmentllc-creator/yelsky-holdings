"""Local Brain market review on a report, then isolated malformed packet controls."""
import json
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1" or urlsplit(url).scheme != "http":
    raise SystemExit("Loopback HTTP report required.")
archive = "--archive" in sys.argv


def faulty(route, mismatch):
    # Only these two negative controls change data, and only inside this tab.
    response = route.fetch(max_redirects=0)
    html = response.text()
    line = next(s for s in html.splitlines() if s.startswith("const report="))
    report = json.loads(line.split("=", 1)[1].rstrip(";"))
    packet = report["market_evidence"]
    if mismatch:
        packet["snapshot_id"] = "different fixture"
    packet["benchmarks"] = {
        "SPY": {"close": 123.45, "as_of": report["as_of"], "source": "Fixture"},
        "QQQ": {"close": 999, "as_of": "2026-02-30"},
        "DIA": {"close": 999, "as_of": "2099-01-01"},
        "IWM": {"close": True, "as_of": report["as_of"]},
    }
    packet["macro_status"] = "available"
    packet["series"] = [{"id": "TEST", "label": "Blocked fixture", "status": "available",
                         "latest": {"date": report["as_of"], "value": 999}}]
    packet["news_status"] = "available"
    packet["headlines"] = [{"title": "Future market fixture", "published_at_utc": "2099-01-01T00:00:00Z",
                             "url": "https://example.org/future"}]
    replaced = "const report=" + json.dumps(report, ensure_ascii=True, separators=(",", ":")) + ";"
    route.fulfill(response=response, body=html.replace(line, replaced, 1))


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for case in ("original", "faults", "mismatch"):
        page = browser.new_page(viewport={"width": 390, "height": 900}, service_workers="block")
        page.set_default_timeout(90000)
        errors, sent = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.route_web_socket("**/*", lambda ws: ws.close())
        if case != "original":
            page.route(url, lambda r: faulty(r, case == "mismatch"))
        page.goto(url+"#brain", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady===true")
        panel = page.locator("#brain-market-evidence")
        page.on("request", lambda r: sent.append(r.url))
        page.locator("#brain-market-sample").click()
        expect(panel).to_contain_text("Insufficient evidence")
        expect(panel).not_to_contain_text("Only one dated close")
        expect(panel).not_to_contain_text("Blocked fixture")
        expect(panel).not_to_contain_text("Future market fixture")
        expect(panel.locator("a")).to_have_count(0)
        if case == "faults":
            expect(panel).to_contain_text("SPY · $123.45")
            for ticker in ["DIA", "QQQ", "IWM"]:
                expect(panel).not_to_contain_text(ticker+" ·")
        else:
            expect(panel).to_contain_text("No dated broad-market ETF closes")
            expect(panel).not_to_contain_text("SPY ·")
        if case == "mismatch":
            expect(panel).to_contain_text("No matching dated market evidence")
        elif case == "original":
            expect(panel).to_contain_text("rights_blocked")
            assert "no verified multi-day" in panel.inner_text().lower()
            if archive:
                expect(panel).to_contain_text("2026-12-25")
                expect(panel).to_contain_text("unconfigured")
        for width in (320, 390, 768, 1280, 1440, 1920, 2560, 3440):
            page.set_viewport_size({"width": width, "height": 900})
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), (case, width)
        page.locator("#brain-market-question").fill("")
        page.locator("#brain-market-review").click()
        expect(panel).to_be_empty()
        expect(page.locator("#brain-market-status")).to_contain_text("Enter a market question")
        assert not errors, errors
        assert not sent, sent
        print(case, "market inputs, cutoff, local-only review and eight widths passed", flush=True)
        page.close()
    browser.close()
