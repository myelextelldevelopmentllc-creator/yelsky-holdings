"""Local identifier converter against synthetic data from the repository normalizer."""
import json
from pathlib import Path
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from research.openfigi_pilot import normalize

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use a loopback SEC fixture.")
requests = [
    {"idType": "TICKER", "idValue": "DEMO", "exchCode": "US"},
    {"idType": "TICKER", "idValue": "DEMO", "micCode": "XNAS"},
    {"idType": "ID_ISIN", "idValue": "US0000000001"},
    {"idType": "ID_ISIN", "idValue": "US0000000002"},
    {"idType": "TICKER", "idValue": "NONE", "exchCode": "US"},
]
results = [
    {"data": [{"figi": "BBG000000001", "compositeFIGI": "BBG000000001"},
              {"figi": "BBG000000002", "shareClassFIGI": "BBG000000003"}]},
    {"data": [{"figi": "BBG000000001", "compositeFIGI": "BBG000000004"}]},
    {"data": [{"figi": "BBG%09d" % i} for i in range(100, 121)]},
    {"error": "Private error"},
    {"warning": "No identifier found."},
]
packet = normalize(requests, results, retrieved_at="2026-12-01T12:00:00Z",
                   request_bytes=json.dumps(requests).encode(), response_bytes=json.dumps(results).encode())

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width":width, "height":920}, service_workers="block")
        errors, remote = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        def intercept(route):
            if route.request.url.startswith(url):
                return route.continue_()
            remote.append(urlsplit(route.request.url).hostname)
            route.abort()
        page.route("**/*", intercept)
        page.goto(url+"#identity")
        panel = page.locator("#identifier-desk")
        panel.locator("summary").click()
        upload = panel.get_by_label("Authorized candidate file")
        def load(data):
            upload.set_input_files({"name":"test.json","mimeType":"application/json","buffer":json.dumps(data).encode()})
        remote.clear()
        load(packet)
        rows = panel.locator("tbody tr")
        expect(rows).to_have_count(4)
        expect(panel).to_contain_text("1 conflicting instruments")
        expect(panel).to_contain_text("2026-12-01T12:00:00Z")
        expect(panel).not_to_contain_text("Private error")
        query = panel.get_by_label("Identifier", exact=True)
        query.fill("demo")
        expect(rows).to_have_count(3)
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("""e=>e.querySelector("summary").append(" · Synthetic fixture")""")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Venue scope").select_option("micCode XNAS")
        expect(rows).to_have_count(1)
        expect(rows).to_contain_text("BBG000000004")
        flags = panel.get_by_label("Review queue")
        rows.locator("select").select_option("Check ADR")
        flags.select_option("Flagged")
        expect(rows).to_have_count(1)
        rows.locator("select").select_option("Unmarked")
        expect(rows).to_have_count(0)
        flags.select_option("All outcomes")
        panel.get_by_label("Identifier type").select_option("ID_ISIN")
        query.fill("US0000000001")
        expect(rows).to_have_count(20)
        panel.get_by_role("button", name="Next", exact=True).click()
        expect(rows).to_have_count(1)
        expect(rows).to_contain_text("BBG000000120")
        query.fill("US0000000002")
        expect(rows).to_contain_text("Provider error")
        query.fill("US0000000003")
        expect(panel).to_contain_text("No such input")
        load(dict(packet, snapshot_id="f"*64))
        expect(panel).to_contain_text("Cannot verify")
        expect(rows).to_have_count(0)
        load(packet)
        expect(rows).to_have_count(4)
        assert not remote, remote
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.goto(url+"#terminal")
        expect(rows).to_have_count(0)
        assert not errors, errors
        print(width, "typed lookup, scope, role conflict, flags, pagination, errors, invalidation and network isolation passed",flush=True)
        page.close()
    browser.close()
