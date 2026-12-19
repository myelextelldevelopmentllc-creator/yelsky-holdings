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
        page.goto(url+"#models")
        panel = page.locator("#bond-study")
        panel.locator("summary").click()
        panel.get_by_label("Clean price").fill("100")
        panel.get_by_label("Annual coupon").fill("5")
        panel.get_by_label("Payments remaining").fill("10")
        expect(panel).to_contain_text("5.0000%")
        expect(panel).to_contain_text("4.485433")
        if width == 1440 and len(sys.argv) > 2:
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Period left").fill("0")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_label("Period left").fill("1")
        panel.get_by_label("Annual coupon").fill("0")
        panel.get_by_label("Clean price").fill("102")
        expect(panel.locator("tbody td").first).to_have_text("-0.395661%")
        panel.get_by_label("Clean price").fill("")
        expect(panel.locator("table")).to_have_count(0)
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
