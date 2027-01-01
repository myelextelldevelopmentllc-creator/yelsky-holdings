"""Browser integration check against the local synthetic SEC report."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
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
        import json
        page.goto(url + "#desk", timeout=60000)
        page.wait_for_function("window.yelskyReportReady === true", timeout=60000)
        section = page.locator("#market-activity")
        section.locator("summary").first.click()
        panel = section.get_by_text("Optional private aggregates", exact=True).locator("..")
        base = dict(source="Synthetic",id="TEST",universe="Fixture",end="2026-01-02",published="2026-01-04",known="2026-01-06")
        rows = [
            dict(base,kind="ats",complete=True,facilities=[dict(name="A",shares=100,trades=1),dict(name="B",shares=300,trades=5)]),
            dict(base,kind="short",interest=900,calendar="Test",basis="Raw",comparable=True,start=base["end"],sessions=1,
                 volumes=[dict(date=base["end"],shares=300)]),
            dict(base,kind="otc",market="OTC equity",venue="Example",shares=500,event=None),
            dict(base,kind="debt",product="144A",unit="USD",category="Unchanged",issues=5,volume=2000,sentiment=None)]
        panel.get_by_label("Local aggregates").set_input_files(
            {"name":"fixture.json","mimeType":"application/json","buffer":json.dumps(rows).encode()})
        expect(panel.locator("table")).to_have_count(4)
        expect(panel).to_contain_text("6,250")
        expect(panel).to_contain_text("144A")
        expect(panel).to_contain_text("session and split evidence missing")
        observation = rows[1]
        receipt = dict(base, start=base["end"], complete=True)
        observation.update(sessionEvidence=dict(receipt, calendar="Test", dates=[base["end"]]),
                           splitEvidence=dict(receipt, events=[], known="2026-01-07"))
        panel.get_by_label("Local aggregates").set_input_files(
            {"name":"dated.json","mimeType":"application/json","buffer":json.dumps(rows).encode()})
        expect(panel).to_contain_text("Local inputs reconciled")
        def metric_values():
            return panel.locator("table").filter(has_text="Days to cover").locator("tbody tr").first.locator("td").all_text_contents()[-3:-1]
        assert metric_values() == ["300", "3"], metric_values()
        panel.get_by_label("Known through").fill("2026-01-06")
        expect(panel).to_contain_text("Split evidence missing or inconsistent")
        assert metric_values() == ["—", "—"], metric_values()
        panel.get_by_label("Known through").fill("2026-01-07")
        expect(panel).to_contain_text("Local inputs reconciled")
        assert metric_values() == ["300", "3"], metric_values()
        if width == 1440 and len(sys.argv) > 2:
            panel.evaluate("node => node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Known through").fill("2026-01-05")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_label("Known through").fill("2026-01-06")
        expect(panel.locator("table")).to_have_count(4)
        panel.get_by_text("Clear activity").click()
        expect(panel.locator("table")).to_have_count(0)
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
