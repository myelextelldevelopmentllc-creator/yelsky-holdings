"""Private journal review and confirmations, local Graphite fixture only."""
import json
import shutil
import sys
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use loopback financials fixture")
key = "yelsky.investment.abbacafe"
record = dict(id="abbacafe", key="0000320193:NASDAQ:AAPL", cik="0000320193",
              ticker="AAPL", exchange="NASDAQ", choice="invest", snapshot_id="fixture",
              cutoff="2026-10-31", review_date="2026-11-03", created_at_utc="2026-10-01T00:00:00.000Z",
              observed_price=49, price_date="2026-09-30", price_source="Fixture", thesis="Private thesis",
              trigger="Review evidence", benchmark="Fixture", horizon="1 year", counter="Risk",
              sources="Fixture", fills=[dict(executed_at_utc="2026-10-02T12:00:00.000Z", quantity=2,
                                            price=50, fee=1, reference="Private-buy",
                                            recorded_at_utc="2026-10-03T00:00:00.000Z")])
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        p = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block", timezone_id="UTC")
        p.set_default_timeout(6500)
        errors, leaks = [], []
        p.on("pageerror", lambda e: errors.append(str(e)))

        def route(r):
            req = r.request
            if "Private-" in req.url or "Private-" in (req.post_data or ""):
                leaks.append(req.url)
            r.continue_() if req.url.startswith(url) else r.abort()

        p.route("**/*", route)
        p.goto(url + "#investments")
        p.locator("#investment-book").wait_for()
        p.evaluate("([key,r])=>localStorage.setItem(key,JSON.stringify(r))", [key,record])
        p.get_by_text("Refresh journal", exact=True).click()
        issuer = p.locator("#investment-security")
        issuer.select_option(record["key"])
        panel = p.locator("#investment-book")
        p.locator("#investment-filter").select_option("notice")
        expect(panel).to_contain_text("Overdue · New share filing")
        expect(panel).to_contain_text("Open cost USD 101.00")
        expect(panel.locator("tbody a")).to_have_attribute("href",
            "https://www.sec.gov/Archives/edgar/data/320193/000032019326000001/0000320193-26-000001-index.htm")
        assert p.evaluate("k=>JSON.parse(localStorage.getItem(k))", key) == record
        p.locator("#investment-filter").select_option("issuer")
        def draft():
            for name, value in (("thesis", "Private-Apple"), ("sources", "Private-SEC"),
                                ("observed-price", "56"), ("price-date", "2026-10-01")):
                p.locator("#investment-"+name).fill(value)

        def cleared():
            for name in ("thesis", "sources", "observed-price", "price-date"):
                expect(p.locator("#investment-"+name)).to_have_value("")
            expect(p.locator("#investment-status")).to_be_empty()
            assert not p.locator("#investment-decision-form").evaluate("form=>form.checkValidity()")

        draft()
        issuer.select_option(label=issuer.locator("option",has_text="MSFT").first.inner_text())
        cleared()
        issuer.select_option(record["key"])
        draft()
        p.keyboard.press("Control+k")
        query = p.locator("#terminal-command-query")
        query.fill("MSFT JOURNAL")
        query.press("Enter")
        expect(issuer).to_have_value("0000789019:N:MSFT")
        cleared()
        expect(panel).to_contain_text("No matching decisions")
        expect(panel.locator("a")).to_have_count(0)
        expect(p.locator("#investment-fill-decision option")).to_have_count(1)
        issuer.select_option(record["key"])
        p.get_by_text("Record a broker-confirmed buy or sale", exact=False).click()
        status = p.locator("#investment-fill-status")

        def submit(side, day, qty, price, fee, ref):
            for name, value in (("decision",record["id"]), ("side",side)):
                p.locator("#investment-fill-"+name).select_option(value)
            for name, value in (("time",f"2026-10-{day}T13:00"), ("quantity",qty), ("price",price),
                                ("fee",fee), ("reference",ref)):
                p.locator("#investment-fill-"+name).fill(str(value))
            p.locator("#investment-fill-form button").click()

        submit("sale",11,3,60,2,"Private-oversell")
        expect(status).to_contain_text("Sale exceeds")
        submit("buy",12,2,70,1,"Private-buy")
        expect(status).to_contain_text("already recorded")
        submit("buy",12,2,70,1,"Private-buy-2")
        expect(status).to_contain_text("Confirmed buy")
        submit("sale",13,3,60,2,"Private-sale")
        expect(status).to_contain_text("Confirmed sale")
        expect(panel).to_contain_text("Open cost USD 70.50 · Realized P/L USD 6.50")
        panel.locator("tbody button").click()
        saved = p.locator("#investment-records")
        expect(saved).to_contain_text("Private-buy × 2 ($101.00), Private-buy-2 × 1 ($70.50)")
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        p.reload()
        expect(panel).to_contain_text("Open cost USD 70.50 · Realized P/L USD 6.50")
        issuer.select_option(record["key"])
        p.get_by_text("Record a broker-confirmed buy or sale", exact=False).click()
        p.evaluate("""k=>{const r=JSON.parse(localStorage.getItem(k));r.thesis='Other tab';
                       localStorage.setItem(k,JSON.stringify(r))}""",key)
        submit("sale",14,1,60,1,"Private-changed")
        expect(status).to_contain_text("Decision changed")
        updated = p.evaluate("k=>JSON.parse(localStorage.getItem(k))",key)
        assert updated["thesis"] == "Other tab" and len(updated["sales"]) == 1
        assert updated["fills"][0] == record["fills"][0]
        assert not errors and not leaks, (errors,leaks)
        print(width, "SEC notices, issuer isolation, FIFO, duplicate, oversell, reload and stale edit passed")
        p.close()
    browser.close()
