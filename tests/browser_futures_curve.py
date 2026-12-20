"""Desktop integration check against the local synthetic SEC report."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

def check_futures_curve(browser, url, capture=None):
    if urlsplit(url).hostname != "127.0.0.1":
        raise SystemExit("Run against the local Graphite fixture")
    for width in (1440, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(12000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        import json
        requests = []
        page.on("request", lambda r: requests.append(r.url) if "identifiers/" in r.url else None)
        page.goto(url+"#identity")
        panel = page.locator("#derivative-contracts")
        panel.locator("summary").first.click()

        def load(data):
            panel.locator('input[type=file]').set_input_files(dict(
                name="synthetic.json", mimeType="application/json", buffer=json.dumps(data).encode()))

        one=dict(id="F1",month="2025-02",expiry="2025-02-20",listed="2024-01-01",known="2024-01-02T00:00:00Z",
                 kind="Future",series="Example",underlying="X",currency="USD",venue="TEST",multiplier=50,source="Synthetic")
        two=dict(one,id="F2",month="2025-03",expiry="2025-03-22")
        def session(day,hold,a,b):
            date="2025-01-0"+str(day)
            def price(key,value):
                return dict(id=key,value=value,known=date+"T17:00:00Z",source="Example")
            return dict(date=date,hold=hold,prices=[price("F1",a),price("F2",b)],cash=price("X",90))
        f=dict(authorized=True,rights="Synthetic",unit="unit",calendar="Fixture",complete=True,version="A",
               rule="Switch at close",known="2025-01-03T00:00:00Z",
               sessions=[session(6,"F1",100,115),session(7,"F2",110,120),session(8,"F2",119,126)])
        f["schedule"] = [dict(date=r["date"],hold=r["hold"]) for r in f["sessions"]]
        switch_day = f["sessions"][1]
        # Use later corrections with a separate receipt for the same session.
        original = switch_day["prices"][0]
        when = "2025-01-09T02:00:00Z"
        switch_day["prices"].insert(0, dict(original, value=105, known=when, source="Revised exit"))
        switch_day["cash"] = [dict(switch_day["cash"], value=95, known=when, source="Revised cash"),
                              switch_day["cash"]]
        panel.get_by_label("Known by UTC").fill("2025-01-09T01:59")
        load(dict(contracts=[one,two],futures=f))
        expect(panel).to_contain_text("115.5")
        expect(panel).to_contain_text("Roll at close")
        expect(panel).to_contain_text("Roll comparison v1")
        basis = panel.locator("h4", has_text="Basis changes").locator("..")
        switch = basis.locator("tbody tr").last.locator("td")
        expect(switch.nth(7)).to_have_text("10")
        expect(switch.nth(8)).to_have_text("10")
        expect(switch.nth(9)).to_have_text("20")
        adjusted = panel.locator("h4", has_text="Back-adjusted settlements").locator("..")
        base = adjusted.locator("tbody tr").last.locator("td")
        expect(base.nth(2)).to_have_text("100")
        expect(base.nth(4)).to_have_text("110")
        expect(base.nth(6)).to_have_text("109.0909091")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        if width==1440 and capture:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=capture)
        detail = panel.get_by_label("Settlement detail")
        expect(detail.locator('option[value="revisions"]')).to_have_count(0)
        expect(panel).not_to_contain_text("Revised exit")
        panel.get_by_label("Known by UTC").fill("2025-01-09T02:00")
        expect(switch.nth(8)).to_have_text("15")
        expect(switch.nth(9)).to_have_text("15")
        detail.select_option("revisions")
        versions = panel.locator("h4", has_text="Settlement revisions").locator("..")
        expect(versions.locator("tbody tr")).to_have_count(4)
        exit_row = versions.locator("tbody tr", has_text="Revised exit")
        expect(exit_row.locator("td").nth(7)).to_have_text("-5")
        expect(versions.locator("tbody tr", has_text="Revised cash").locator("td").nth(7)).to_have_text("5")
        expect(versions.locator("tbody tr", has_text="Superseded")).to_have_count(2)
        detail.select_option("changes")
        moves = panel.locator("h4", has_text="Same-contract changes").locator("..")
        expect(moves.locator("tbody tr")).to_have_count(4)
        first = moves.locator("tbody tr", has_text="2025-01-06").filter(has_text="F1")
        expect(first.locator("td").nth(7)).to_have_text("250")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        detail.select_option("revisions")
        panel.get_by_label("Known by UTC").fill("2025-01-08T16:59")
        expect(versions).to_have_count(0)
        expect(panel).not_to_contain_text("Revised cash")
        expect(panel).to_contain_text("Missing settlement")
        expect(panel).not_to_contain_text("115.5")
        expect(adjusted).to_have_count(0)
        expect(basis.locator("tbody tr").first.locator("td").nth(10)).to_have_text("Missing settlement")
        missing = [f["sessions"][0],dict(f["sessions"][1],cash=None),f["sessions"][2]]
        load(dict(contracts=[one,two],futures=dict(f,sessions=missing)))
        expect(switch.nth(10)).to_have_text("Missing cash")
        expect(switch.nth(9)).not_to_have_text("20")
        load(dict(contracts=[one,two],futures=dict(f,sessions=f["sessions"][::2])))
        expect(panel).to_contain_text("differs from the declared schedule")
        expect(adjusted).to_have_count(0)
        load(dict(contracts=[one,two],futures=dict(f,authorized=False)))
        expect(panel).to_contain_text("verify private price rights")
        expect(panel).not_to_contain_text("Settlement return chain")
        expect(detail).to_have_count(0)
        expect(basis).to_have_count(0)
        expect(adjusted).to_have_count(0)
        panel.get_by_label("Type",exact=True).select_option("Put")
        expect(panel).to_contain_text("0 matching contracts")
        expect(panel).not_to_contain_text("verify private price rights")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "Futures roll methods, rights and cutoff passed", flush=True)
        page.close()


if __name__ == "__main__":
    url = sys.argv[1].rstrip("/") + "/"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        check_futures_curve(browser, url, sys.argv[2] if len(sys.argv)>2 else None)
        browser.close()
