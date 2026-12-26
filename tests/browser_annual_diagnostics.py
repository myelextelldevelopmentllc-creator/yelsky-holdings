"""Annual controls and receipt boundaries on the local synthetic SEC report."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Run against the local Graphite fixture")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 1280, 1920, 2560, 3440, 390):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(4500)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url+"#universe")
        panel = page.locator("#annual-diagnostics")
        panel.locator("summary").first.click()
        panel.get_by_label("Ticker or CIK").fill("AAPL")
        panel.get_by_label("SEC issuer").select_option(index=1)
        panel.get_by_text("Load annual facts").click()
        expect(panel).to_contain_text("AAPL · Fiscal year ending")
        expect(panel).to_contain_text("Incomplete")
        panel.get_by_label("Issued common").select_option("no")
        expect(panel.locator("tbody tr").filter(has_text="No common equity issued")).to_contain_text("Yes")
        if width == 1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        # The default loopback data has fixture accession labels. Exercise
        # complete and conflicting SEC-shaped receipts in this browser only.
        expect(panel).to_contain_text("DuPont ROE withheld")
        def packet(route):
            response = route.fetch()
            data = response.json()
            latest, opening = data["history"][:2]
            for y in (latest, opening):
                y["values"].update(assets=100, equity=50)
                for key, tag in [("assets", "Assets"), ("equity", "StockholdersEquity")]:
                    y["evidence"][key] = dict(y["evidence"]["revenue"], tag=tag, value=y["values"][key])
                    y["evidence"][key].pop("start", None)
                    y["period_starts"].pop(key, None)
                accession = "0000320193-" + y["period_end"][2:4] + "-000001"
                for receipt in y["evidence"].values():
                    receipt["accession"] = accession
            if fault == "mixed":
                opening["evidence"]["equity"]["accession"] = "0000320193-25-000002"
            elif fault == "cutoff":
                latest["evidence"]["revenue"]["filed"] = data["as_of"]
            elif fault == "issuer":
                data["cik"] = "0000789019"
            elif fault == "version":
                data["snapshot_id"] = "different"
            elif fault == "failed":
                route.fulfill(status=503, body="Offline")
                return
            route.fulfill(response=response, json=data)

        page.route(url+"index-financials/0000320193.json", packet)
        for fault in ("valid", "mixed", "cutoff", "issuer", "version", "failed", "recovered"):
            panel.get_by_text("Load annual facts").click()
            if fault in ("issuer", "version", "failed"):
                expect(panel).to_contain_text("Matching annual facts unavailable")
                expect(panel.locator("table, a")).to_have_count(0)
                continue
            cells = panel.locator("table").first.locator("tbody tr td")
            if fault in ("mixed", "cutoff"):
                reason = "Different filings" if fault == "mixed" else "Incomplete inputs"
                expect(panel).to_contain_text("DuPont ROE withheld · "+reason)
                expect(cells.last).to_have_text("—")
            else:
                expect(cells.nth(4)).to_have_text("0.13333")
                expect(cells.nth(5)).to_have_text("1.2")
                expect(cells.nth(6)).to_have_text("2")
                expect(cells.last).to_have_text("0.32")
                expect(panel).not_to_contain_text("DuPont ROE withheld")
        panel.get_by_label("Ticker or CIK").fill("MSFT")
        expect(panel.locator("table")).to_have_count(0)
        expect(panel.get_by_label("Issued common")).to_have_value("")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
