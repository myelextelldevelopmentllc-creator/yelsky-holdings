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
        import json
        page.goto(url)
        panel = page.locator("#venue-sessions")
        panel.locator("summary").first.click()
        date = "2025-03-10"
        base = dict(source="Synthetic", version="1", published="2025-01-03T00:00:00Z", known="2025-01-04T00:00:00Z")
        early = dict(base, date=date, kind="Early close", windows=[
            dict(phase="Regular", start=date+"T13:30:00Z", end=date+"T17:00:00Z"),
            dict(phase="Post", start=date+"T17:00:00Z", end=date+"T20:00:00Z")])
        data = dict(zone="America/New_York", from_="2025-03-08", to=date, venue="TEST", sessions=[
            dict(base, date="2025-03-08", kind="Weekend", windows=[]), early],
            prints=[dict(venue="TEST", id=str(i), instrument="TEST", unit="shares", condition="Lot",
                         size=100, source="Synthetic", at=date+stamp, known=date+"T17:01:00Z")
                    for i, stamp in enumerate(["T16:59:00Z", "T17:00:00Z"])])
        data["from"] = data.pop("from_")
        upload = panel.get_by_label("Venue JSON")

        def load(packet):
            upload.set_input_files(dict(name="calendar.json", mimeType="application/json", buffer=json.dumps(packet).encode()))

        load(data)
        expect(panel.locator("table")).to_have_count(3)
        expect(panel).to_contain_text("1 missing")
        expect(panel).to_contain_text("09:30:00")
        expect(panel.locator("table").last.locator("tbody tr")).to_have_count(2)
        expect(panel.locator("table").last).to_contain_text("Post")
        if width == 1440 and len(sys.argv) > 2:
            panel.evaluate("node => node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        cutoff = panel.get_by_label("Known by UTC")
        cutoff.fill(date+"T17:00")
        expect(panel.locator("table")).to_have_count(2)
        panel.get_by_label("Show days").select_option("Missing")
        expect(panel.locator("tbody tr")).to_have_count(1)
        expect(panel.locator("tbody")).to_contain_text("2025-03-09")
        load(dict(data, sessions=[early,early]))
        expect(panel).to_contain_text("Two schedules")
        expect(panel.locator("table")).to_have_count(0)
        load(data)
        expect(panel.locator("table")).to_have_count(2)
        cutoff.fill("2027-01-01T00:00")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_text("Clear calendar").click()
        expect(panel.locator('[role="status"]')).to_be_empty()
        expect(upload).to_have_value("")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
