"""Desktop integration check against the local synthetic SEC report."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Run against the local Graphite fixture")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(4500)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        def sec_fixture(route):
            response = route.fetch()
            data = response.json()
            for item in data["rows"]:
                if item["cik"] == "0000320193":
                    item["evidence"]["revenue"]["accession"] = "0000320193-26-000001"
            route.fulfill(response=response, json=data)
        page.route("**/chunk-*.json", sec_fixture)
        page.goto(url)
        page.wait_for_function("window.yelskyReportReady")
        assert page.evaluate("YelskySEC.version") == 1
        assert page.evaluate("YelskySEC.list().includes('0000320193')")
        result = page.evaluate("YelskySEC.annual('320193','revenue')")
        assert result and result["value"] == 120 and result["filed"] < "2026-11-17", result
        assert page.evaluate("Object.isFrozen(YelskySEC) && Object.isFrozen(YelskySEC.metrics)")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
