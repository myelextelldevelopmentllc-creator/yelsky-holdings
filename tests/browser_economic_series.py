"""Check country data provenance and missing observations in a loopback report."""
import csv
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
        errors, requests = [], []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())


        def deliver(route):
            requests.append(route.request.url)
            if archive:
                return route.continue_()
            return route.fulfill(json=sample)

        p.route(endpoint, deliver)
        p.goto(url+"#desk", wait_until="domcontentloaded")
        p.get_by_role("button", name="MACRO · Economy", exact=True).click()
        p.locator("#economy-official").click()
        expect(p.locator("#economy-status")).to_contain_text("World Bank WDI", timeout=40000)
        p.locator("#economy-indicator").select_option("TX.VAL.MRCH.CD.WT")
        p.locator("#economy-year").select_option("2025")
        stamp = "2026-12-16" if archive else "2026-01-01"

        p.locator("#graphite-functions").get_by_text("Charts", exact=True).click()
        p.locator("#gp-mode").select_option("Economics")
        source = p.locator("#gp-source")
        expect(source).to_contain_text("source updated "+stamp)
        expect(source).not_to_contain_text("Local WDI")
        with p.expect_download() as download:
            p.locator("#gp-output").click()
        with open(download.value.path(), encoding="utf-8-sig") as f:
            data = list(csv.DictReader(f))
        assert all("WDI" in r["source"] and stamp in r["source"] and "2025" in r["source"] for r in data)
        amounts = {r["label"]: float(r["value"]) for r in data}
        assert amounts["CAN"] == (554636000000 if archive else 0)
        if not archive:
            assert amounts == {"CAN": 0, "USA": 5}

        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors, errors
        print(width, "archive" if archive else "fixture", "country source, date and missingness passed", flush=True)
        p.close()
    browser.close()
