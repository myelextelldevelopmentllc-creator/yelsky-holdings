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
        page.goto(url+"#risk")
        text = "date,return_pct,benchmark_pct\n"+"\n".join(
            f"{date(2026,1,1)+timedelta(days=i)},{2 if i%2 else -2},{-1 if i%2 else 1}" for i in range(45))
        page.locator("#risk-import").set_input_files({"name":"synthetic.csv","mimeType":"text/csv","buffer":text.encode()})
        panel=page.locator("#hedge-candidates")
        panel.locator("summary").click()
        candidates="date,AAA,BBB,CCC\n"+"\n".join(
            f"{date(2026,1,1)+timedelta(days=i)},{(4 if i%2 else -4)*(1 if i<30 else -1)},{-1 if i%2 else 1},0" for i in range(45))
        panel.get_by_label("Candidate returns CSV").set_input_files(
            dict(name="synthetic.csv",mimeType="text/csv",buffer=candidates.encode()))
        panel.get_by_text("Rank candidates").click()
        expect(panel).to_contain_text("2 eligible · 1 excluded")
        expect(panel).to_contain_text("-300.00%")
        expect(panel).to_contain_text("Increased risk")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Calibration sessions").fill("36")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_text("Rank candidates").click()
        expect(panel).to_contain_text("10 later sessions")
        page.get_by_text("Clear returns",exact=True).click()
        expect(panel).to_have_count(0)
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
