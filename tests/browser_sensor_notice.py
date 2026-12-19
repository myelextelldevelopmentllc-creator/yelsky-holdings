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
        p.goto(url + "#desk")
        p.get_by_role("button", name="MACRO · Economy", exact=True).click()
        panel = p.locator("#sensor-notice")
        panel.locator("summary").click()
        cutoff = panel.get_by_label("Notice through (UTC)")
        expect(panel.locator('input[type="file"]')).to_have_count(0)
        if archive:
            expect(panel).to_contain_text("Scheduled date passed")
            expect(panel).to_contain_text("Observed end confirmed")
            expect(panel).to_contain_text("Science collection ended on the observed end date")
            expect(panel).to_contain_text("NOAA-20 VIIRS")
            expect(panel).to_contain_text("No automatic substitution")
            expect(panel.locator("a").first).to_have_attribute(
                "href", "https://science.nasa.gov/blogs/science-news/2026/11/17/nasas-terra-mission-to-end/")
            cutoff.fill("2026-12-01")
            expect(panel).to_contain_text("Scheduled today")
            cutoff.fill("2026-11-27")
            expect(panel).to_contain_text("Upcoming")
            cutoff.fill("2026-12-07")
            expect(panel).to_contain_text("Observed end unconfirmed")
            expect(panel).to_contain_text("Unknown")
            cutoff.fill("2026-12-08")
            expect(panel).to_contain_text("Observed end confirmed")
            expect(panel).to_contain_text("2026-12-01")
            cutoff.fill("2026-11-26")
        expect(panel).to_contain_text("No notices recorded")
        expect(panel.locator("a,table")).to_have_count(0)
        cutoff.fill("2027-01-01")
        expect(panel).to_contain_text("Choose a date")
        expect(panel.locator("a,table")).to_have_count(0)
        assert not errors, errors
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "archive" if archive else "fixture", "passed", flush=True)
        p.close()
    browser.close()
