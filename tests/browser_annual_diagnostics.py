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
        page.goto(url+"#universe")
        panel = page.locator("#annual-diagnostics")
        panel.locator("summary").first.click()
        panel.get_by_label("Ticker or CIK").fill("AAPL")
        panel.get_by_label("SEC issuer").select_option(index=1)
        panel.get_by_text("Load annual facts").click()
        expect(panel).to_contain_text("AAPL · Fiscal year ending")
        expect(panel).to_contain_text("Incomplete")
        panel.get_by_label("Issued common").select_option("no")
        expect(panel.locator("tbody tr").filter(has_text="No common equity issued")).to_contain_text("Yes")
        if width == 1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Ticker or CIK").fill("MSFT")
        expect(panel.locator("table")).to_have_count(0)
        expect(panel.get_by_label("Issued common")).to_have_value("")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
