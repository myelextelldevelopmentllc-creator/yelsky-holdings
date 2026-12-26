"""Use the local issuer report with the 21 December UK factsheets. No provider calls."""
import csv
import json
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check(page, width):
    page.set_viewport_size({"width": width, "height": 960})
    panel = page.locator("#uk-trade")
    time = panel.get_by_label("UK trade known through ET")
    flow = panel.get_by_label("UK trade direction")
    kind = panel.get_by_label("UK trade type")
    category = panel.get_by_label("UK trade category")
    partner = panel.get_by_label("UK trade partner")
    download = panel.get_by_role("button", name="Export UK trade CSV")
    chart = panel.get_by_role("group")
    table = panel.get_by_role("region", name="UK trade observations")
    panel.get_by_role("button", name="Latest UK trade").click()
    expect(panel.locator('input[type="file"]')).to_have_count(0)
    expect(panel).to_contain_text("Current GBP, non-seasonally adjusted")
    expect(panel).to_contain_text("seasonally adjusted headlines use a different basis")
    assert time.input_value() == time.get_attribute("max")
    assert time.input_value() >= "2026-12-22T00:00"
    assert partner.locator("option").count() == 10
    if width <= 390:
        table.focus()
        page.keyboard.press("ArrowRight")
        page.wait_for_function("document.querySelector('#uk-trade [role=region]').scrollLeft>0")

    def capture(count, bars):
        with page.expect_download() as event:
            download.click()
        with event.value.path().open(encoding="utf-8-sig", newline="") as stream:
            rows = list(csv.DictReader(stream))
        assert len(rows) == count and "private-check" not in str(rows)
        actual = panel.evaluate("""p=>({
          table:Array.from(p.querySelectorAll('tbody tr'), row=>({
            cells:Array.from(row.cells,c=>c.textContent),source:row.querySelector("a").href})),
          links:Array.from(p.querySelectorAll('a'),a=>a.href),
          safe:Array.from(p.querySelectorAll('a'),a=>a.target==="_blank" && a.rel==="noopener noreferrer"),
          bars:Array.from(p.querySelectorAll('[role=group] button'),b=>{
            const track=b.querySelector('span[aria-hidden=true]'), fill=track.firstElementChild;
            const w=track.getBoundingClientRect().width;
            return {text:b.textContent,width:w,share:100*fill.getBoundingClientRect().width/w,
              fits:b.scrollWidth<=b.clientWidth+2 && b.scrollHeight<=b.clientHeight+2};
          }),
          through:p.querySelector('input').value,
          body:p.innerText,
          fits:p.scrollWidth<=p.clientWidth+2 && document.documentElement.scrollWidth<=innerWidth+2
        })""")
        assert actual["fits"] and all(actual["safe"]), width
        assert len(actual["bars"]) == bars
        assert all(urlsplit(url).hostname in {"www.gov.uk", "assets.publishing.service.gov.uk",
                                             "www.nationalarchives.gov.uk"} for url in actual["links"])
        for r, line in zip(rows, actual["table"], strict=True):
            assert r["Known through ET"] == actual["through"] and r["Published"] == "2026-12-21"
            assert r["Published"] < r["Report before"]
            assert r["Reporter"] == "United Kingdom" and r["Source"] == line["source"]
            assert r["Terms"] in actual["links"] and r["Attribution"] in actual["body"]
            assert r["Collection"] in actual["links"] and r["Limits"] in actual["body"]
            assert r["Source"].endswith("#page=" + r["Page"])
            assert r["Period end"] == "2026-06-30" and r["Comparison end"] == "2025-06-30"
            assert r["Basis"] == "Current GBP, non-seasonally adjusted"
            amount = "£" + r["GBP amount"] + " " + r["Scale"] if r["Rank"] else "—"
            share = r["Published share percent"] + "%" if r["Rank"] else "—"
            assert line["cells"][:7] == [r["From"] + " → " + r["To"], r["Rank"] or "—",
                                        r["Category as printed"] or r["Category"] or "—", amount, share,
                                        r["Change as printed"] or "—", r["Coverage"]]
        leaders = not partner.input_value() and not category.input_value()
        shown = [r for r in rows if r["Rank"] and (r["Rank"] == "1" or not leaders)]
        for bar, row in zip(actual["bars"], shown, strict=True):
            assert bar["width"] > 0 and bar["fits"]
            assert abs(float(row["Published share percent"]) - bar["share"]) < 0.05
            assert row["Category as printed"] in bar["text"] and row["GBP amount"] in bar["text"]
            assert (row["From"] + " → " + row["To"]) in bar["text"]
        return rows

    goods = capture(45, 9)
    assert goods[0]["GBP amount"] == "18.6" and goods[0]["Published share percent"] == "24.3"
    assert any(r["Category"] == "67 - Iron & steel" and r["Change as printed"].endswith("0.05%")
               and not r["Change percent"] for r in goods)
    assert any(r["Change as printed"] == "an increase of > 100%" and not r["Change percent"] for r in goods)
    chart.get_by_role("button").first.focus()
    page.keyboard.press("Enter")
    expect(partner).to_have_value("DEU")
    expect(table.locator("tbody tr")).to_have_count(5)
    chart.get_by_role("button").first.click()
    expect(partner).to_have_value("")
    expect(category).to_have_value("78M - Cars")
    cars = capture(9, 5)
    assert cars[2]["Coverage"].startswith("Outside") and not cars[2]["GBP amount"]
    flow.select_option("exports")
    expect(panel).to_contain_text("United Kingdom → Germany")
    category.select_option("")
    exports = capture(45, 9)
    assert exports[0]["GBP amount"] == "5.0" and exports[3]["Change percent"] == "-3"
    kind.select_option("services")
    services = capture(25, 8)
    assert any(r["Category as printed"] == "Travel**" and r["Change as printed"] == "*"
               and not r["Change percent"] and "understated" in r["Coverage"] for r in services)
    flow.select_option("imports")
    assert any(r["Category"] == "Travel" and r["Published share percent"] == "64.9"
               and r["Partner"] == "Spain" for r in capture(25, 8))
    partner.select_option("ARE")
    unavailable, = capture(1, 0)
    assert "unavailable" in unavailable["Coverage"] and not unavailable["Rank"]
    assert not unavailable["Source list size"] and not unavailable["GBP amount"]
    for moment in ("2026-12-21T23:59", time.get_attribute("max")[:-2] + "01"):
        time.fill(moment)
        expect(download).to_be_disabled()
        assert panel.locator("a,table,[role=group]").count() == 0
        assert not category.locator("option").count() and not partner.locator("option").count()
        assert "Germany" not in panel.inner_html() and "assets.publishing" not in panel.inner_html()
    time.fill("2026-12-22T00:00")
    expect(panel).to_contain_text("24 published rows")
    expect(download).to_be_enabled()


def main():
    origin = sys.argv[1].rstrip("/") + "/"
    if urlsplit(origin).hostname != "127.0.0.1" or urlsplit(origin).scheme != "http":
        raise SystemExit("Use the local loopback report")
    widths = list(map(int, sys.argv[2:])) or [320, 390, 1280, 1440, 1920, 2560, 3440]
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        page = browser.new_page(viewport={"width": widths[0], "height": 960}, service_workers="block")
        page.set_default_timeout(45000)
        errors, downloads, outside = [], [], []
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.on("download", lambda event: downloads.append(event.suggested_filename))

        def local(route):
            if route.request.url.startswith(origin):
                return route.continue_()
            outside.append(route.request.url)
            route.abort()

        page.route("**/*", local)
        page.goto(origin + "#desk", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady===true")
        page.get_by_role("button", name="MACRO · Economy", exact=True).click()
        trade = page.locator("#country-edges")
        trade.get_by_text("Trade dependencies", exact=False).click()
        panel = trade.locator("#uk-trade")
        panel.locator(":scope > summary").focus()
        page.keyboard.press("Enter")
        expect(panel.get_by_role("status")).to_contain_text("45 published rows", timeout=30000)
        outside.clear()
        # Isolation control only. No real private figures or account.
        private = dict(reporter="USA", flow="import", start="2024-01-01", end="2024-12-31",
                       product="private-check", edition="test", unit="USD",
                       edges=[dict(partner="CAN", value=437, known="2025-06-01", evidence="private-check",
                                   basis="CIF", confidence="private-check")])
        trade.get_by_label("Trade JSON").set_input_files({
            "name": "private.json", "mimeType": "application/json", "buffer": json.dumps(private).encode()})
        expect(trade).to_contain_text("CAN → USA")
        for index, width in enumerate(widths, 1):
            check(page, width)
            assert len(downloads) == index * 6
            print("Passed", width, "six downloads", flush=True)
        expect(trade).to_contain_text("CAN → USA")
        expect(panel).not_to_contain_text("private-check")
        assert not errors and not outside, (errors, len(outside))
        browser.close()


if __name__ == "__main__":
    main()
