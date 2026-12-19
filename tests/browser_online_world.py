"""Check automatic comparison, private precedence and failure recovery on a local report."""
import json
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use a local SEC report")
archive = "--archive" in sys.argv
endpoint = url + "world-indicators.json"


def batch(day="2026-01-10", total=2):
    meta = dict(sourceid="2", page=1, pages=1, total=total, lastupdated=day)
    rows = [dict(countryiso3code=code, country=dict(value=code),
                 indicator=dict(id="TX.VAL.MRCH.CD.WT"), date="2025", value=value)
            for code, value in [("USA", 1), ("CAN", 0)]]
    return [[meta, rows]]


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(35000)
        calls, errors, held = [], [], []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())

        def respond(route):
            calls.append(route.request)
            assert "authorization" not in route.request.headers and "cookie" not in route.request.headers
            if len(calls) == 1:
                if archive:
                    return route.continue_()
                return route.fulfill(json=batch())
            if len(calls) == 2:
                return route.fulfill(json=batch("2099-01-15"))
            if len(calls) == 3:
                return route.fulfill(json=batch(total=3))
            return route.abort()

        page.route(endpoint, respond)
        page.goto(url+"#desk", wait_until="domcontentloaded")
        macro = page.get_by_role("button", name="MACRO · Economy", exact=True)
        macro.click()
        status = page.locator("#economy-status")
        expect(status).to_contain_text("World Bank WDI", timeout=50000)
        expect(status).to_contain_text("21600 unique" if archive else "2 unique")
        expect(status).to_contain_text("Source updated")
        expect(page.locator("#economy-import")).to_be_hidden()
        picker = page.locator("#economy-indicator")
        picker.select_option("TX.VAL.MRCH.CD.WT")
        page.locator("#economy-search").fill("CAN")
        expect(page.locator("#economy-results tbody tr")).to_have_count(1)
        if not archive:
            expect(page.locator("#economy-results tbody tr td").nth(2)).to_have_text("0")
        macro.click()
        assert len(calls) == 1
        for _ in range(3):
            page.locator("#economy-official").click()
            expect(status).to_contain_text("Previous valid batch retained")
            expect(page.locator("#economy-search")).to_have_value("CAN")
            expect(page.locator("#economy-results tbody tr")).to_have_count(1)
        assert len(calls) == 4
        page.locator("#global-economy > details > summary").click()
        page.locator("#economy-clear").click()
        macro.click()
        expect(page.locator("#economy-results tbody tr")).to_have_count(0)
        assert len(calls) == 4
        if not archive:
            page.route(endpoint, lambda route: held.append(route))
            page.reload(wait_until="domcontentloaded")
            macro.click()
            expect(status).to_contain_text("Loading the published")
            page.locator("#global-economy > details > summary").click()
            page.locator("#economy-rights").check()
            page.locator("#economy-import").set_input_files(dict(
                name="local.json", mimeType="application/json", buffer=json.dumps(batch()[0]).encode()))
            expect(status).to_contain_text("Imported 2")
            assert len(held) == 1
            with page.expect_event("requestfinished", predicate=lambda req: req.url == endpoint):
                held[0].fulfill(json=batch())
            macro.click()
            expect(status).to_contain_text("Imported 2")
            assert len(held) == 1
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "archive" if archive else "fixture", "automatic loading, retention, privacy and clearing passed")
        page.close()
    browser.close()
