"""Exercise the shared World Bank loader from the first desktop view."""
import json
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use a loopback site")
archive = "--archive" in sys.argv
endpoint = url+"world-indicators.json"
sample = [[dict(sourceid="2", page=1, pages=1, total=3, lastupdated="2026-01-01"),
           [dict(countryiso3code=c, country=dict(value=c), indicator=dict(id="TX.VAL.MRCH.CD.WT"),
                 date="2025", value=v) for c, v in [("USA", 5), ("CAN", 0), ("ITA", None)]]]]

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        p = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        p.set_default_timeout(40000)
        errors, requests, held = [], [], []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())

        def deliver(route):
            requests.append(route.request.url)
            if archive:
                return route.continue_()
            if len(requests) == 1:
                held.append(route)
                return
            return route.fulfill(json=sample)

        def view(name):
            p.locator("#graphite-functions").get_by_text(name, exact=True).click()

        p.route(endpoint, deliver)
        p.goto(url+"#terminal", wait_until="domcontentloaded")
        status = p.locator("#economy-status")
        country = p.locator("#atlas-place")
        with p.expect_request(endpoint):
            view("Map")
        if not archive:
            country.select_option("CAN")
            assert len(held) == 1
            held[0].fulfill(json=sample)
        expect(status).to_contain_text("World Bank WDI", timeout=40000)
        if archive:
            country.select_option("CAN")
        expect(country).to_have_value("CAN")
        expect(p.locator("#atlas-detail")).to_contain_text("554,636,000,000" if archive else " · 0 · ")
        if not archive:
            country.select_option("ITA")
            expect(p.locator("#atlas-detail")).to_contain_text("Missing")
            country.select_option("CAN")
        view("Charts")
        mode = p.locator("#gp-mode")
        mode.select_option("Economics")
        expect(p.locator("#gp-plot svg")).to_have_count(1)
        assert requests == [endpoint]
        view("Map")
        country.select_option("CAN")
        p.locator("#atlas-macro").click()
        expect(p.locator("#economy-country-a")).to_have_value("CAN")
        p.locator("#global-economy > details > summary").click()
        p.locator("#economy-clear").click()
        view("Charts")
        expect(p.locator("#gp-output")).to_be_disabled()
        view("Map")
        expect(p.locator("#atlas-legend")).to_contain_text("No economic observations")
        assert len(requests) == 1
        p.goto(url+"?second=1#terminal", wait_until="domcontentloaded")
        view("Charts")
        with p.expect_request(endpoint):
            mode.select_option("Economics")
        expect(p.locator("#gp-plot svg")).to_have_count(1, timeout=40000)
        expect(p.locator("#gp-output")).to_be_enabled()
        view("Map")
        country.select_option("CAN")
        p.locator("#atlas-macro").click()
        p.locator("#global-economy > details > summary").click()
        p.locator("#economy-rights").check()
        p.locator("#economy-import").set_input_files(dict(
            name="private.json", mimeType="application/json", buffer=json.dumps(sample[0]).encode()))
        expect(status).to_contain_text("Imported 3")
        view("Map")
        country.select_option("CAN")
        expect(p.locator("#atlas-detail")).to_contain_text(" · 0 · ")
        view("Charts")
        expect(p.locator("#gp-source")).to_contain_text("2 observations")
        assert requests == [endpoint, endpoint]
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors, errors
        print(width, "archive" if archive else "fixture", "Atlas and GP direct load, reuse, clearing and private precedence passed", flush=True)
        p.close()
    browser.close()
