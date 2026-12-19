"""Desktop checks on a loopback report. --archive uses saved public data."""
import json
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
        p.goto(url+"#universe", wait_until="domcontentloaded")
        panel = p.locator("#saved-universe")
        panel.locator("summary").click()
        state = panel.get_by_label("Coverage", exact=True)
        cohort = panel.get_by_label("Published cohort")
        find = panel.get_by_label("Filter saved comparisons")
        rows = panel.locator("tbody tr")
        left = panel.get_by_label("First strategy")
        right = panel.get_by_label("Second strategy")
        expect(panel).to_contain_text("Both 742" if archive else "Neither 2", timeout=40000)
        if archive:
            expect(rows).to_have_count(15)
            panel.get_by_text("More comparisons").click()
            expect(panel).to_contain_text("showing 16")
            cohort.select_option("sic_73")
            find.fill("MSFT")
            expect(rows).to_have_count(1)
            expect(rows).to_contain_text("76.15")
            expect(rows).to_contain_text("62.20")
            expect(rows).to_contain_text("0000789019")
        else:
            state.select_option("Neither")
            expect(rows).to_have_count(2)
            expect(panel).to_contain_text("insufficient_factor_coverage")
        right.select_option("quality")
        expect(panel).to_contain_text("two different")
        expect(rows).to_have_count(0)
        find.fill("")
        left.select_option("event_driven")
        cohort.select_option("")
        expect(panel).to_contain_text("Left run")
        right.select_option("value")
        state.select_option("Both")
        expect(rows).to_have_count(0)
        state.select_option("Left only" if archive else "Neither")
        expect(rows.first).to_be_visible()
        assert not errors, errors
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "archive" if archive else "fixture", "passed", flush=True)
        p.close()
    browser.close()
