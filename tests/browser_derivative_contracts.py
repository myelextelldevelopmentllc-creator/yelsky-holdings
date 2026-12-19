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
        requests = []
        page.on("request", lambda r: requests.append(r.url) if "identifiers/" in r.url else None)
        page.goto(url+"#identity")
        panel = page.locator("#derivative-contracts")
        panel.locator("summary").first.click()
        file = panel.get_by_label("Contract JSON")
        base = dict(venue="TEST", underlying="TEST1", currency="USD", series="Synthetic", source="Fixture",
                    listed="2025-01-02", expiry="2025-06-20", multiplier=100, known="2025-01-01T00:00:00Z")
        contracts = [dict(base,kind=kind,id=kind+str(i),strike=i,exercise="European")
                     for i in range(100,112) for kind in ("Call","Put")]
        contracts.append(dict(base, kind="Future", id="Future1", month="2025-07"))
        v = dict(metric="Volume",source="Synthetic",at="2025-04-01T20:00:00Z",known="2025-04-01T20:00:00Z")
        observations = [dict(v,id=c["id"],count=3 if c["kind"]=="Call" else 6) for c in contracts[:-1]]
        observations += [dict(v,id="Call100",metric="Interest",count=4,known="2025-04-02T12:00:00Z"),
                         dict(v,id="Call100",metric="Quote",bid=1.15,ask=1.25,feed="Indicative",currency="USD")]

        def load(rows):
            raw = json.dumps(dict(contracts=rows,observations=observations)).encode()
            file.set_input_files(dict(name="test.json",mimeType="application/json",buffer=raw))

        load(contracts)
        expect(panel).to_contain_text("25 matching")
        expect(panel.locator("table").first.locator("tbody tr")).to_have_count(20)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        expect(panel.locator("table").last).to_contain_text("24/24")
        panel.get_by_role("button",name="Next").click()
        expect(panel.locator("table").first.locator("tbody tr")).to_have_count(5)
        panel.get_by_label("Max strike").fill("100")
        expect(panel).to_contain_text("2 matching")
        expect(panel.locator("table").last).to_contain_text("2.0000")
        expect(panel.locator("table").last).to_contain_text("Incomplete input")
        expect(panel.locator("table").nth(1)).to_contain_text("Indicative")
        if width == 1440 and len(sys.argv) > 2:
            panel.evaluate("node => node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Known by UTC").fill("2025-04-02T11:59")
        expect(panel.locator("table").nth(1)).not_to_contain_text("Open interest")
        panel.get_by_label("Known by UTC").fill("2025-01-01T12:00")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_label("Known by UTC").fill("2025-06-20T12:00")
        panel.get_by_role("button",name="Reset filters").click()
        panel.get_by_label("Type",exact=True).select_option("Future")
        expect(panel).to_contain_text("2025-07")
        expect(panel.locator("table")).to_have_count(1)
        load(contracts+[contracts[0]])
        expect(panel).to_contain_text("Duplicate contract")
        expect(panel.locator("table")).to_have_count(0)
        load(contracts)
        expect(panel).to_contain_text("25 matching")
        panel.get_by_label("ID, series").fill("Put100")
        expect(panel).to_contain_text("1 matching")
        expect(panel).to_contain_text("One side only")
        page.goto(url+"#desk")
        expect(panel.locator("table")).to_have_count(0)
        expect(file).to_have_value("")
        assert not requests, requests
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
