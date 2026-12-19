"""Desktop checks on a loopback report. --archive uses saved public data."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use a local report")
archive = "--archive" in sys.argv

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        p = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        p.set_default_timeout(40000)
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        p.goto(url, wait_until="domcontentloaded")
        search = p.locator("#monitor-search")
        search.fill("MSFT" if archive else "AAPL")
        p.locator("#monitor-body button").first.click()
        host = p.locator("#terminal-filing")
        bridge = host.locator("#eps-share-bridge")
        expect(host).to_be_visible()
        if archive:
            expect(bridge).to_contain_text("7,426,000,000")
            expect(bridge).to_contain_text("7,446,000,000")
            expect(bridge).to_contain_text("20,000,000")
            expect(bridge).to_contain_text("0.27%")
            expect(host).to_contain_text("7,426,194,552")
            expect(host.locator("a").first).to_have_attribute(
                "href", "https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm")
            p.locator("#graphite-functions").get_by_text("Monitor").click()
            search.fill("AAPL")
            p.locator("#monitor-body button").first.click()
            expect(bridge).to_contain_text("58,566,000")
            expect(host).not_to_contain_text("0001193125-26-436133")
        else:
            expect(bridge).to_have_count(0)
        assert not errors, errors
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "archive" if archive else "fixture", "passed", flush=True)
        p.close()
    browser.close()
