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
        from datetime import date, timedelta
        page.goto(url)
        page.locator("#monitor-search").fill("AAPL")
        page.locator("#monitor-body button").first.click()
        page.locator("#graphite-functions").get_by_text("Charts").click()
        text = "date,open,high,low,close,volume\n"+"\n".join(
            f"{date(2025, 1, 1)+timedelta(days=i)},10,{90 if i==399 else 14},9,{10+i%4},1000"
            for i in range(400))
        for kind in ("price", "benchmark"):
            name = "synthetic-"+kind+".csv"
            page.locator("#gp-"+kind).set_input_files({"name":name,"mimeType":"text/csv","buffer":text.encode()})
            expect(page.locator("#gp-load")).to_contain_text(name)
        panel = page.locator("#gp-daily")
        expect(panel).to_contain_text("90 · 2026-02-04")
        expect(panel).to_contain_text("399 · synthetic-benchmark")
        expect(panel.locator("tbody td").nth(4)).to_have_text("1")
        panel.locator("summary").click()
        expect(panel.locator("table").last.locator("tbody tr")).to_have_count(12)
        if width == 1440 and len(sys.argv) > 2:
            panel.evaluate("node => node.scrollIntoView({block: 'center'})")
            panel.screenshot(path=sys.argv[2])
        page.locator("#gp-window").select_option("20")
        page.locator("#gp-back").click()
        expect(panel).to_contain_text("14 · 2026-01-25")
        expect(panel).not_to_contain_text("2026-02-04")
        page.locator("#gp-mode").select_option("Financials")
        expect(panel).to_have_count(0)
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
