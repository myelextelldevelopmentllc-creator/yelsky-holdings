"""Exercise Macro on a local Graphite report without contacting providers."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import expect, sync_playwright

from browser_financials import fixture


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(browser, url, width):
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    errors, calls = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(8000)
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())

    def series(route):
        calls.append(route.request.method)
        if len(calls) > 1:
            route.fulfill(status=503, body="")
            return
        route.fulfill(json={"checked": "2026-10-15T17:21:00Z", "series": {
            "t2y": [["2026-10-14", 3.04]], "t10y": [["2026-10-14", 3.01]],
            "payroll": [["2026-09", 150000]], "PPI": [["2026-09", 200]]}})

    page.route("**/series", series)
    code = "NY.GDP.MKTP.KD.ZG"
    page.route("**/world-indicators.json", lambda r: r.fulfill(json=[[
        {"sourceid": "2", "page": 1, "pages": 1, "total": 3, "lastupdated": "2026-08-01"},
        [{"countryiso3code": iso, "country": {"value": iso}, "indicator": {"id": code},
          "date": "2024", "value": 1} for iso in ("CAN", "USA", "WLD")]]]))
    page.goto(url+"#desk")
    page.get_by_role("button", name="MACRO · Economy", exact=True).click()
    panel = page.locator("#macro-replay")
    expect(panel).to_have_count(1)
    panel.locator("summary").first.click()
    mode = panel.get_by_label("Replay source", exact=True)
    metrics = panel.get_by_label("Replay series", exact=True)
    published = panel.get_by_label("Published by", exact=True)
    through = panel.get_by_label("Period through", exact=True)
    known = panel.get_by_label("Known by", exact=True)
    output = panel.locator(".macro-replay-output")
    metrics.select_option("bea:nipa:real_gdp:qoq_saar")
    through.fill("2026-03-31")
    published.fill("2026-04-08")
    expect(output.locator("table")).to_have_count(0)
    expect(metrics).to_have_value("bea:nipa:real_gdp:qoq_saar")
    published.fill("2026-09-29")
    expect(output).to_contain_text("2.1")
    expect(output).not_to_contain_text("2.5")
    published.fill("2026-09-30")
    expect(output).to_contain_text("2.5")
    expect(output).to_contain_text("0.4 pp")
    expect(output.locator("a[href$='gdp2q26-3rd.pdf#page=8']").first).to_be_visible()
    assert output.locator(".tablewrap").evaluate("e=>e.scrollWidth<=e.clientWidth+2"), width
    output.locator("summary").first.click()
    expect(output.locator("a[href$='gdp1q26-3rd.pdf#page=4']")).to_be_visible()
    published.fill("2026-12-31")
    expect(output.locator("table")).to_have_count(0)
    mode.select_option("receipt")
    expect(output).to_contain_text("−3 bp")
    expect(output).to_contain_text("Stale")
    through.fill("2026-10-14")
    expect(output.locator("table")).to_have_count(0)
    through.fill("2026-10-15")
    expect(output).to_contain_text("−3 bp")
    page.locator("#load-series").click()
    expect(output.locator("table")).to_have_count(0)
    expect(page.locator("#economy-country-a option[value=CAN]")).to_have_count(1)
    mode.select_option("private")
    file = panel.locator("input[type=file]")
    expect(file).to_be_disabled()
    panel.get_by_role("checkbox").check()

    def load(rows):
        file.set_input_files({"name": "synthetic.json", "mimeType": "application/json",
                              "buffer": json.dumps(rows).encode()})

    fiscal = {"code": "CAN", "series": "GC.BAL.CASH.GD.ZS", "unit": "% GDP", "adjustment": "Annual",
              "period": "2023", "value": -1.25, "published": "2024-08-16", "known": "2024-08-17",
              "citation": "https://data.worldbank.org/indicator/GC.BAL.CASH.GD.ZS"}
    load([fiscal, dict(fiscal, value=0, published="2025-03-18", known="2025-04-02")])
    expect(output).to_contain_text("1.25 pp")
    known.fill("2025-04-01")
    expect(output).to_contain_text("-1.25")
    expect(output).not_to_contain_text("2025-03-18")
    assert panel.evaluate("e=>e.scrollWidth<=e.clientWidth+2"), width
    load([dict(fiscal, code="WLD")])
    expect(panel).to_contain_text("row 1")
    expect(output.locator("table")).to_have_count(0)
    load([fiscal])
    expect(output).to_contain_text("-1.25")
    panel.get_by_role("checkbox").uncheck()
    expect(output.locator("table")).to_have_count(0)
    assert calls == ["GET", "GET"] and not errors, (calls, errors)
    page.close()
    print(f"{width}px · releases, revisions, missing receipt, fiscal scope and private clear passed", flush=True)


if __name__ == "__main__":
    with TemporaryDirectory() as tmp, sync_playwright() as p:
        root = Path(tmp) / "report"
        fixture(root)
        with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(root))) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                browser = p.chromium.launch(executable_path=shutil.which("chromium"), headless=True)
                for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
                    check(browser, f"http://127.0.0.1:{server.server_port}/", width)
                browser.close()
            finally:
                server.shutdown()
                thread.join()
