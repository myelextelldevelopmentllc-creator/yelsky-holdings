"""Exercise public historical USDC figures, original links, export and rewind."""
import csv
import io
from pathlib import Path
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
assert urlsplit(url).hostname == "127.0.0.1"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 390, 320, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 990}, service_workers="block")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url+"#desk", wait_until="domcontentloaded", timeout=60000)
        panel = page.locator("#disclosed-usdc")
        expect(panel.locator("summary").first).to_be_visible(timeout=60000)
        panel.locator("summary").press("Enter")
        expect(panel.locator("input[type=file]")).to_have_count(0)
        expect(panel.get_by_role("status")).to_contain_text("USD millions")
        expect(panel).to_contain_text("access-denied tokens and pending burns")
        body = panel.locator("tbody tr")
        expect(body).to_have_count(8)
        assert body.first.locator("td").all_text_contents() == [
            "2026-09-30", "Q3", "73,879", "73,264", "13,868", "104,304", "103,694",
            "+610", "+130", "2026-11-04 ↗"], body.first.locator("td").all_text_contents()
        original = panel.get_by_text("Circle 10-Q ↗", exact=True)
        expect(original).to_have_attribute("href", "https://www.sec.gov/Archives/edgar/data/"
            "1876042/000187604226000311/crcl-20260930.htm")
        expect(panel).to_contain_text("Opening 73,269")
        expect(panel).to_contain_text("change less net issuance 0")
        if "--capture" in sys.argv and width in (1440, 390):
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=Path(sys.argv[sys.argv.index("--capture")+1])/f"usdc-{width}.png")
        body.nth(1).locator("button").press("Enter")
        expect(original).to_have_attribute("href", "https://www.sec.gov/Archives/edgar/data/"
            "1876042/000187604226000248/crcl-20260630.htm")
        day = panel.get_by_label("USDC filings through", exact=True)
        day.fill("2026-11-03")
        expect(body).to_have_count(6)
        expect(panel.locator('a[href*="000187604226000311"]')).to_have_count(0)
        mode = panel.get_by_label("Period basis", exact=True)
        mode.select_option(label="Quarter")
        expect(body).to_have_count(4)
        export = panel.get_by_text("Export USDC", exact=True)
        with page.expect_download() as dl:
            export.click()
        rows = list(csv.DictReader(io.StringIO(dl.value.path().read_bytes().decode("utf-8-sig"))))
        assert len(rows) == 4
        assert all(r["Asset"] == "USDC" and r["Unit"] == "USD millions" and r["Filed"] <= "2026-11-03"
                   and "000187604226000311" not in str(r) for r in rows)
        assert rows[0]["Closing"] == "73269" and rows[0]["Net issuance"] == "-3780"
        assert rows[0]["YoY change"] == "11936" and rows[0]["Opening"] == "77049"
        mode.select_option(label="Year")
        expect(body).to_have_count(2)
        expect(body.first).to_contain_text("+31,409")
        day.fill("2026-03-08")
        expect(panel).to_contain_text("No qualifying")
        expect(export).to_be_disabled()
        expect(panel.locator("a,table")).to_have_count(0)
        day.fill("")
        expect(panel).to_contain_text("Check the date")
        day.fill("2026-03-09")
        expect(body).to_have_count(2)
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "Circle closing, original, flow, bridge, CSV, rewind and error recovery passed", flush=True)
        page.close()
    browser.close()
