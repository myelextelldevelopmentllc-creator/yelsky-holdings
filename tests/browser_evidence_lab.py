"""Desktop integration check against the local synthetic SEC report."""
import json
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
        def sec_fixture(route):
            response = route.fetch()
            data = response.json()
            for item in data["rows"]:
                if item["cik"] == "0000320193":
                    item["evidence"]["revenue"]["accession"] = "0000320193-26-000001"
                    item["evidence"]["operating_income"]["accession"] = "0000320193-26-000001"
            route.fulfill(response=response, json=data)
        page.route("**/chunk-*.json", sec_fixture)
        page.goto(url)
        page.wait_for_function("window.yelskyReportReady")
        def choose(command):
            page.keyboard.press("Control+k")
            query=page.locator("#terminal-command-query")
            query.fill(command)
            query.press("Enter")

        choose("AAPL FA")
        page.locator("#shell-research-group").select_option("A")
        page.locator("#shell-inspect").click()
        page.locator("#shell-inspector-group").select_option("A")
        panel=page.locator("#shell-annual-rule")
        panel.locator("summary").click()
        output=panel.get_by_role("status")
        expect(output).to_contain_text("Match · 0.166")
        panel.locator("input").fill("0.2")
        expect(output).to_contain_text("No match")
        panel.get_by_label("Ratio (×)").select_option("below")
        expect(output).to_contain_text("Match · 0.166")
        panel.get_by_label("Question").select_option(index=1)
        expect(output).to_contain_text("2 of 2")
        expect(output.locator("a")).to_have_count(2)
        with page.expect_download() as download:
            output.locator("button").click()
        rule=json.loads(download.value.path().read_text())
        a,b=rule["inputs"]
        assert a["value"]/b["value"] == rule["ratio"] < rule["threshold"]
        assert rule["match"] and rule["cik"]=="0000320193"
        if width==1440 and len(sys.argv)>2:
            panel.screenshot(path=sys.argv[2])
        choose("NEWS")
        expect(output).to_be_visible()
        choose("MSFT FA")
        expect(output.locator("a")).to_have_count(0)
        expect(panel).not_to_contain_text("0000320193")
        panel.get_by_label("Question").select_option(index=2)
        expect(output).to_contain_text("Missing")
        panel.locator("input").fill("")
        expect(output.locator("button")).to_have_count(0)
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"annual rule, JSON replay, route and issuer isolation passed")
        page.close()
    browser.close()
