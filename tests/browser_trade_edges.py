"""Check private trade evidence alongside independently dated public releases."""
from argparse import ArgumentParser
import json
import shutil
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

parser = ArgumentParser(description=__doc__)
parser.add_argument("url")
parser.add_argument("screenshot", nargs="?")
parser.add_argument("--pre-archive", action="store_true", help="Expect a legacy build without public services.")
args = parser.parse_args()
url = args.url.rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Run against the local Graphite fixture")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 1280, 1920, 2560, 3440, 320, 390):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(4500)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url+"#desk")
        page.get_by_role("button", name="MACRO · Economy", exact=True).click()
        panel = page.locator("#country-edges")
        panel.get_by_text("Trade dependencies", exact=False).click()
        edge = dict(partner="CAN",value=30,known="2026-01-01",basis="CIF",evidence="Fixture",confidence="Review",
                    mirror=dict(value=28,known="2026-01-03",basis="FOB",evidence="Mirror"))
        batch = dict(reporter="USA",flow="import",start="2025-01-01",end="2025-12-31",unit="USD",product="Example",
                     edition="Synthetic",total=dict(value=100,known="2026-01-02",evidence="Fixture"),
                     edges=[edge,dict(edge,partner="MEX",value=70,mirror=None,known="2026-01-03")])
        # Multiple releases have their own date and tables. Keep assertions on
        # this analyst packet independent even if a public release is open.
        local = panel.get_by_role("group", name="Private trade comparison", exact=True, include_hidden=True)
        time = local.get_by_label("Known through", exact=True)
        release = panel.get_by_label("Services known through ET", exact=True)
        # Older generator versions omit the optional release packet entirely.
        # A present but corrupt packet must fail the control check.
        has_book = not args.pre_archive
        if has_book:
            expect(release).to_have_count(1, timeout=30000)
            original = release.input_value()
            assert original and time.input_value() == original[:10]
        else:
            expect(panel.locator("#service-releases")).to_have_count(0)
        local.get_by_label("Trade JSON", exact=True).set_input_files(
            {"name":"trade.json","mimeType":"application/json","buffer":json.dumps(batch).encode()})
        expect(local).to_contain_text("Partner HHI 5,800")
        expect(local).to_contain_text("CAN → USA")
        expect(local).to_contain_text("70%")
        expect(local.locator("svg text")).to_have_count(3)
        expect(local.locator("table")).to_have_count(2)
        if width == 1440 and args.screenshot:
            panel.evaluate("node => node.scrollIntoView({block:'center'})")
            panel.screenshot(path=args.screenshot)
        time.fill("2026-01-02")
        expect(local.locator("tbody tr")).to_have_count(1)
        expect(local).not_to_contain_text("MEX")
        expect(local.locator("tbody")).not_to_contain_text("FOB")
        local.get_by_text("Clear trade", exact=True).click()
        expect(local.locator("table")).to_have_count(0)
        if has_book:
            expect(release).to_have_value(original)
        else:
            expect(release).to_have_count(0)
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "public and private" if has_book else "older private-only report", "passed")
        page.close()
    browser.close()
