"""Exercise private point-denominated studies without making network requests."""
import csv
import io
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use a loopback report")
bars = "\n".join(f"2024-01-{i:02},100,103,99,101" for i in range(1,15)) + "\n2024-01-15,110,116,109,112"

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (320,390,1280,1440,1920,2560,3440):
        page = browser.new_page(viewport={"width":width,"height":960}, service_workers="block")
        page.set_default_timeout(30000)
        errors = []
        page.on("pageerror",lambda err: errors.append(str(err)))
        page.route("**/*",lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url)
        page.locator("#monitor-search").fill("AAPL")
        page.locator("#monitor-body button").first.click()
        page.locator("#graphite-functions").get_by_text("Charts",exact=True).click()
        page.locator("#gp").get_by_text("Local market data",exact=True).click()
        target = page.get_by_label("Daily price target")
        apply = page.get_by_role("button", name="Apply bars", exact=True)
        entry = page.locator("#gp-entry")
        entry.fill("2024-01-02,12,14,10,11,210")
        apply.click()
        target.select_option("benchmark")
        entry.fill("2024-01-02,44,45,42,43,812")
        apply.click()
        target.select_option("index")
        for key,value in (("name","Sample"),("source","https://example.org/series"),
                          ("date","2024-01-16"),("publisher","Example <sample>")):
            page.locator("#gp-index-"+key).fill(value)
        entry.fill(bars)
        apply.click()
        expect(page.locator("#gp-facts")).to_contain_text("Example <sample>")
        expect(page.locator("#gp-source")).to_contain_text("index points")
        assert "USD" not in page.locator("#gp-history").inner_text()
        assert "Volume" not in page.locator("#gp-plot").inner_text()
        atr = page.locator("#gp-cursor-atr")
        expect(atr).to_have_text("ATR (14) · 4.785714 points")
        slider = page.locator("#gp-plot input[type=range]")
        slider.press("ArrowLeft")
        expect(atr).to_have_text("ATR (14) · 4 points")
        slider.press("ArrowLeft")
        expect(atr).to_have_text("ATR (14) · — points")
        entry.fill(bars + ",0")
        apply.click()
        expect(page.locator("#gp-load")).to_contain_text("Entry rejected")
        with page.expect_download() as export:
            page.locator("#gp-output").click()
        rows = list(csv.DictReader(io.StringIO(export.value.path().read_text(encoding="utf-8-sig"))))
        assert len(rows)==15 and rows[-1]["index"]=="Sample" and "symbol" not in rows[0]
        assert rows[-1]["unit"]=="index points" and "volume" not in rows[0]
        assert rows[-1]["source"]=="https://example.org/series" and rows[-1]["close"]=="112"
        page.locator("#gp-interval").select_option("week")
        expect(atr).to_have_text("ATR (14) · 4.785714 points")
        page.locator("#gp-instrument").select_option("ticker")
        expect(page.locator("#gp-source")).to_contain_text("AAPL")
        expect(page.locator("#gp-plot")).to_contain_text("volume 210")
        page.locator("#gp-instrument").select_option("index")
        page.get_by_role("button",name="Clear bars",exact=True).click()
        expect(page.locator("#gp-instrument")).to_be_hidden()
        expect(page.locator("#gp-source")).to_contain_text("AAPL")
        expect(page.locator("#gp-daily")).to_contain_text("Entered reference")
        assert not errors, errors
        page.close()
        print(width,"index studies, cursor, source, export and ticker isolation passed",flush=True)
    browser.close()
