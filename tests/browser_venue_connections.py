"""Check the historical SEC evidence comparison with the December 25 archive on loopback."""
import csv
from decimal import Decimal
import json
from shutil import which
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def review_width(page, panel, box, width):
    page.set_viewport_size({"width": width, "height": 970})
    day = box.get_by_label("Venue evidence through")
    group = box.get_by_label("Evidence population")
    region = box.get_by_role("region", name="Venue evidence table")
    save = box.get_by_role("button", name="Export venue evidence")
    reset = box.get_by_role("button", name="Reset venue comparison")
    selected = region.locator("button[aria-pressed=true]")

    def capture(count):
        expect(region.locator("tbody tr")).to_have_count(count)
        expect(selected).to_have_count(1)
        assert box.evaluate("""b=>document.documentElement.scrollWidth<=innerWidth+1 &&
            b.scrollWidth<=b.clientWidth+1 && [...b.querySelectorAll('input,select,a,button')]
            .filter(x=>!x.closest('table')).every(x=>x.getBoundingClientRect().left>=-1 &&
                x.getBoundingClientRect().right<=innerWidth+1 && x.scrollWidth<=x.clientWidth+1)"""), width
        with page.expect_download() as dl:
            save.click()
        assert dl.value.suggested_filename == "venue-evidence-" + day.input_value() + ".csv"
        with dl.value.path().open(encoding="utf-8-sig", newline="") as stream:
            data = list(csv.DictReader(stream))
        cells = region.locator("tbody tr").evaluate_all("rs=>rs.map(r=>[...r.cells].map(c=>c.textContent))")
        assert len(data) == count and "Private fixture" not in str(data)
        for item, row in zip(data, cells, strict=True):
            assert len(item) == 14 and item["Report date"] == "2026-12-25"
            assert item["Evidence through"] == day.input_value()
            assert item["Issued or filed"] <= item["Available"] <= item["Evidence through"]
            assert [row[0], *row[2:]] == [item[key] for key in (
                "Measure", "Unit", "Population", "Period or event", "Basis", "Available")]
            if item["Value"]:
                assert Decimal(item["Value"]) == Decimal(row[1].replace(",", ""))
            else:
                assert row[1] == "—" and item["Unit"] == "Issuer notice"
            assert item["Original"].startswith("https://www.sec.gov/") and item["Source"] and item["Scope"]
        return data

    def empty():
        expect(save).to_be_disabled()
        expect(box.locator("table,a")).to_have_count(0)
        expect(box.get_by_role("status")).not_to_have_text("")

    reset.click()
    original = capture(25)
    group.select_option("Listed off-exchange")
    last = region.get_by_role("button", name="Total less components", exact=True).last
    last.focus()
    page.keyboard.press("Enter")
    expect(last).to_have_attribute("aria-pressed", "true")
    expect(box.locator("a")).to_have_attribute("href", original[-1]["Original"])
    expect(box).to_contain_text("rounding gap")
    spread = capture(8)
    expect(last).to_have_attribute("aria-pressed", "true")
    assert [r["Value"] for r in spread if r["Basis"] == "Calculated"] == ["0", "0.01"]
    day.fill("2014-03-19")
    empty()
    day.fill("2014-03-20")
    expect(region.locator("tbody tr")).to_have_count(8)
    group.select_option("Broker populations")
    empty()
    day.fill("2026-06-17")
    firms = capture(3)
    assert sorted(int(r["Value"]) for r in firms) == [595, 806, 3277]
    expect(box.locator("a")).to_have_count(2)
    day.fill("2026-06-16")
    empty()
    group.select_option("Overnight activity")
    day.fill("2026-09-10")
    assert sum("ATS" in r["Unit"] for r in capture(6)) == 4
    group.select_option("OTC equities")
    day.fill("2026-12-19")
    notices = capture(8)
    assert notices[0]["Period or event"] == "2026-12-17"
    assert "0001104659-26-139112" in notices[0]["Source"]
    expect(box).to_contain_text("Common shares cancelled")
    day.fill("2026-12-18")
    assert "139112" not in box.inner_html() and "cancelled" not in box.inner_text()
    assert len([r for r in capture(7) if r["Unit"] == "Issuer notice"]) == 2
    for invalid in ("2026-12-26", ""):
        day.fill(invalid)
        empty()
    reset.click()
    expect(day).to_have_value("2026-12-25")
    expect(group).to_have_value("All evidence")
    assert capture(25) == original
    if width in (390, 1440):
        private = panel.get_by_text("Optional private aggregates", exact=True)
        private.click()
        record = dict(start="2024-11-01", end="2024-11-30", known="2024-12-04", published="2024-12-03",
                      definition="Test", source="Synthetic", id="A", universe="Private fixture", version="a",
                      citation="Table 1", kind="registrations", firms=None, coverage="Partial", registration="Example")
        panel.get_by_label("Local aggregates").set_input_files({
            "name": "test.json", "mimeType": "application/json", "buffer": json.dumps([record]).encode()})
        expect(panel).to_contain_text("Private fixture")
        expect(box).not_to_contain_text("Private fixture")
        assert capture(25) == original
        expect(panel).to_contain_text("Private fixture")
        panel.get_by_role("button", name="Clear activity", exact=True).click()
        private.click()
        expect(panel).not_to_contain_text("Private fixture")
        expect(region.locator("tbody tr")).to_have_count(25)


def run():
    origin = sys.argv[1].rstrip("/") + "/"
    if urlsplit(origin).hostname != "127.0.0.1" or not origin.startswith("http://127.0.0.1:"):
        raise SystemExit("Use an HTTP loopback report at 127.0.0.1")
    widths = list(map(int, sys.argv[2:])) or [320, 390, 1280, 1440, 1920, 2560, 3440]
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which("chromium") or pw.chromium.executable_path)
        page = browser.new_page(viewport={"width": widths[0], "height": 970}, service_workers="block")
        page.set_default_timeout(45000)
        errors, outside, downloads = [], [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("download", lambda item: downloads.append(item.suggested_filename))

        def local(route):
            if route.request.url.startswith(origin):
                return route.continue_()
            outside.append(route.request.url)
            route.abort()

        page.route("**/*", local)
        page.goto(origin + "#desk", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady===true")
        panel = page.locator("#market-activity")
        panel.locator(":scope > summary").click()
        box = panel.locator("#venue-connections")
        expect(box.locator("select,table")).to_have_count(0)
        expect(panel.get_by_label("Local aggregates")).to_be_hidden()
        outside.clear()
        box.locator("summary").focus()
        page.keyboard.press("Enter")
        for width in widths:
            start = len(downloads)
            review_width(page, panel, box, width)
            assert not errors and not outside, (errors, outside)
            assert len(downloads) - start == (8 if width in (390, 1440) else 7)
            print(width, len(downloads) - start, "venue exports, inspection and publication checks passed", flush=True)
        browser.close()


if __name__ == "__main__":
    run()
