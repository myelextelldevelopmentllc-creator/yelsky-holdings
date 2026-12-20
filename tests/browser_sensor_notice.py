"""Desktop checks on a loopback report. --archive uses saved public data."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

def check_sensor_notice(browser, url, archive=False):
    if urlsplit(url).hostname != "127.0.0.1":
        raise SystemExit("Use a local report")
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
            expect(panel).to_contain_text("MODIS science collection ended")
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
            expect(panel.locator("a")).to_have_count(2)
            expect(panel.locator("a").last).to_have_attribute(
                "href", "https://forum.earthdata.nasa.gov/viewtopic.php?t=8395")
            expect(panel).not_to_contain_text("MCST")
            cutoff.fill("2026-12-08")
            expect(panel.locator("a")).to_have_count(3)
            expect(panel.locator("a").last).to_have_attribute("href","https://mcst.gsfc.nasa.gov/news/terra-modis-end-science")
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
        print(width, "Terra announcement and confirmation cutoffs passed", flush=True)
        p.close()


def check_dated_notice(browser, local_server):
    from pathlib import Path
    from tempfile import TemporaryDirectory
    from browser_financials import fixture
    import json
    with TemporaryDirectory() as folder:
        path = Path(folder)
        fixture(path)
        file = path / "index.html"
        html = file.read_text()
        raw = html.split("const report=", 1)[1].split(";\nconst $", 1)[0]
        report = json.loads(raw)
        # Only this loopback fixture advances to the confirmation horizon.
        report["as_of"] = "2026-12-19"
        file.write_text(html.replace(raw, json.dumps(report), 1))
        with local_server(path) as url:
            check_sensor_notice(browser, url + "/", True)


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        check_sensor_notice(browser, sys.argv[1].rstrip("/") + "/", "--archive" in sys.argv)
        browser.close()
