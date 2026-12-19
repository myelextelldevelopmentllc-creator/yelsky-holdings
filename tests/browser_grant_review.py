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
        page.goto(url+"#investments")
        issuer = page.locator("#investment-security")
        issuer.select_option(label=issuer.locator("option",has_text="AAPL").first.inner_text())
        import json
        panel=page.locator("#grant-review")
        panel.locator("summary").first.click()
        link=dict(cik="0000320193",assignee_id="A",start="2023-10-01",end=None,
                  known="2024-07-02",decision="confirmed",url="https://example.invalid/review",reviewer="Fixture")
        grants=[dict(patent_id=str(12345000+i),patent_date="2024-06-01",known="2024-06-02",
                     patent_title="Synthetic device "+str(i),assignees=[dict(assignee_id="A",assignee_organization="Example Corp")])
                for i in range(16)]
        files=panel.get_by_label("Utility grants JSON")
        files.set_input_files(dict(name="sample.json",mimeType="application/json",
                                   buffer=json.dumps(dict(patents=grants,links=[link])).encode()))
        run=panel.get_by_text("Review grants")
        run.click()
        expect(panel.locator("tbody tr")).to_have_count(15)
        panel.get_by_text("Next grants").click()
        expect(panel.locator("tbody tr")).to_have_count(1)
        panel.get_by_label("Filter patents").fill("device 1")
        expect(panel.locator("tbody tr")).to_have_count(7)
        expect(panel.locator("a").first).to_have_attribute("href","https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/12345001")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Evidence through").fill("2024-07-01")
        expect(panel.locator("a")).to_have_count(0)
        run.click()
        expect(panel).to_contain_text("16 with unresolved")
        expect(panel).not_to_contain_text("Example Corp")
        issuer.select_option(label=issuer.locator("option",has_text="MSFT").first.inner_text())
        expect(files).to_have_value("")
        expect(panel).not_to_contain_text("unresolved")
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
