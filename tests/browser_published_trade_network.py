"""Local issuer report with published US goods, motor and services packets."""
import csv
import json
import math
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check(page, width):
    page.set_viewport_size({"width": width, "height": 960})
    panel = page.locator("#published-trade-network")
    time = panel.get_by_label("Network known through ET")
    kind = panel.get_by_label("Trade source")
    issue = panel.get_by_label("Source issue")
    product = panel.get_by_label("Trade product")
    period = panel.get_by_label("Trade window")
    flow = panel.get_by_label("Direction of US trade")
    query = panel.get_by_label("Find a trade partner")
    export = panel.get_by_role("button", name="Export network CSV")
    latest = panel.get_by_role("button", name="Latest network")
    grid = panel.get_by_role("region", name="Trade network ledger")
    graph = panel.get_by_role("group")
    latest.click()
    expect(panel.locator('input[type="file"]')).to_have_count(0)
    expect(panel).to_contain_text("No import required")
    expect(grid.locator("tbody tr")).to_have_count(233)
    assert time.input_value() == time.get_attribute("max")
    assert issue.input_value() == "2026-12-08T08:30-05:00"
    assert period.input_value() == "2026-10" and kind.input_value() == "goods"

    def verify_arrows(inbound, count):
        expect(graph).to_have_attribute("aria-label", "Partners to United States" if inbound
                                        else "United States to partners")
        expect(graph.locator("svg path")).to_have_count(count)
        expect(graph.locator("polygon")).to_have_count(count)
        assert graph.evaluate("""(g,inbound)=>{
          const box=g.querySelector("svg").getBoundingClientRect();
          const buttons=Array.from(g.querySelectorAll("button"));
          if(!(box.width>0 && box.height>0) || !buttons.length) return false;
          return Array.from(g.querySelectorAll("path")).every((p,i)=>{
            const b=buttons[i].getBoundingClientRect();
            const first=p.getPointAtLength(0),last=p.getPointAtLength(p.getTotalLength());
            const tip=g.querySelectorAll("polygon")[i].points[1];
            return last.x>first.x && tip.x>last.x && b.width>0 && b.height>0 &&
              buttons[i].scrollWidth<=buttons[i].clientWidth+2 &&
              Math.abs(box.top+(inbound?first.y:last.y)-b.top-b.height/2)<1;
          });
        }""", inbound)
        assert graph.locator('[aria-pressed="true"]').count() == 1

    def download(count):
        with page.expect_download() as event:
            export.click()
        with event.value.path().open(encoding="utf-8-sig", newline="") as stream:
            rows = list(csv.DictReader(stream))
        assert len(rows) == count and "private-check" not in str(rows)
        body = grid.locator("tbody tr").evaluate_all("""lines=>lines.map(line=>({
          values: Array.from(line.cells,cell=>cell.innerText),
          url: line.querySelector("a").href
        }))""")
        assert len(body) == count
        selected, cutoff, name = issue.input_value(), time.input_value(), product.input_value()
        for row, shown in zip(rows, body, strict=True):
            assert row["Published"] == selected and row["Published"][:10] < row["Report before"]
            assert row["Known through ET"] == cutoff and row["Product"] == name
            assert row["Partner"] in shown["values"][0] and row["Value source"] == shown["url"]
            for prefix, pos in (("", 1), ("Opposite ", 4)):
                key, measure = ("Opposite value", "Opposite weight percent") if pos == 4 else ("Value", "Weight percent")
                world = "Opposite world" if pos == 4 else "World"
                mark = "Opposite mark" if pos == 4 else "Source mark"
                if row[key]:
                    assert float(shown["values"][pos].replace(",", "")) == float(row[key])
                    weight = 100 * float(row[key]) / float(row[world])
                    assert math.isclose(float(row[measure]), weight, rel_tol=1e-12)
                    assert shown["values"][pos + 1] == ("<0.001%" if 0 < weight < .001 else f"{weight:.3f}%")
                else:
                    assert shown["values"][pos] == (row[mark] or "Outside named list")
                    assert shown["values"][pos + 1] == "—" and row[measure] == ""
                assert urlsplit(row[prefix + ("world source" if prefix else "World source")]).hostname in {
                    "www.census.gov", "www.bea.gov", "apps.bea.gov"}
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 2")
        assert panel.evaluate("p=>p.scrollWidth <= p.clientWidth + 2")
        assert panel.locator("a").evaluate_all("""links=>links.every(a=>
            a.target==='_blank' && a.rel==='noopener noreferrer')""")
        return rows

    verify_arrows(True, 6)
    graph.get_by_role("button").nth(2).focus()
    page.keyboard.press("Enter")
    expect(graph.get_by_role("button").nth(2)).to_have_attribute("aria-pressed", "true")
    panel.get_by_role("button", name="Next links").click()
    expect(panel).to_contain_text("Positive links 7–12")
    panel.get_by_role("button", name="Previous links").click()
    if width <= 390:
        grid.focus()
        page.keyboard.press("ArrowRight")
        page.wait_for_function("document.querySelector('#published-trade-network [role=region]').scrollLeft>0")
    all_goods = download(233)
    assert next(r for r in all_goods if r["Partner"] == "Taiwan")["Value"] == "33103.9"
    grid.get_by_role("button", name="Zimbabwe", exact=True).click()
    expect(panel).to_contain_text("Zimbabwe → United States")
    query.fill("Canada")
    verify_arrows(True, 1)
    expect(panel).to_contain_text("35,045.7 / 387,158.9")
    flow.select_option("exports")
    verify_arrows(False, 1)
    canada = download(1)[0]
    assert canada["Value"] == "30149.6" and canada["World"] == "227158.9"
    query.fill("impossible partner")
    expect(export).to_be_disabled()
    assert not panel.locator("table,svg").count()
    period.select_option("2025 YTD 10")
    query.fill("Taiwan")
    expect(panel).to_contain_text("44,659.7 / 1,820,304.4")
    assert grid.locator("a").first.get_attribute("href").endswith("#page=63")
    kind.select_option("motor")
    assert not query.input_value()
    motors = download(22)
    assert next(r for r in motors if r["Partner code if supplied"] == "AUS")["Opposite confidence"] == "Outside named list"
    flow.select_option("imports")
    query.fill("MEX")
    assert download(1)[0]["Value"] == "13678"
    expect(panel).to_contain_text("13,678 / 35,257")
    time.fill("2026-12-08T08:29")
    assert period.input_value() == "2026-09" and kind.input_value() == "motor"
    assert "trad1026" not in panel.inner_html() and "ft900_2610" not in panel.inner_html()
    time.fill("2026-03-08T02:30")
    expect(panel).to_contain_text("daylight saving gap")
    assert not panel.locator("option,a,table,svg").count()
    time.fill("2019-10-15T23:59")
    expect(export).to_be_disabled()
    assert not panel.locator("option,a,table,svg").count()
    time.fill("2019-10-16T00:00")
    assert kind.input_value() == "service" and kind.locator("option").count() == 1
    assert "trad1026" not in panel.inner_html() and "ft900_2610" not in panel.inner_html()
    expect(panel).to_contain_text("Release time unavailable")
    period.select_option("2016")
    annual = download(72)
    assert next(r for r in annual if r["Partner"] == "Cyprus")["Source mark"] == "(D)"
    product.select_option("Maintenance and repair services n.i.e.")
    query.fill("Cyprus")
    expect(panel).to_contain_text("No positive published weights")
    assert not panel.locator("svg").count()
    assert download(1)[0]["Value"] == "0"
    query.fill("Bulgaria")
    expect(grid).to_contain_text("(*)")
    period.select_option("2018")
    product.select_option("Travel (all purposes)")
    query.fill("Ireland")
    travel = download(1)[0]
    assert travel["Value"] == "2759" and travel["Opposite value"] == "1845"
    assert travel["Value source"].endswith("#page=28") and travel["Source line"] == "17"
    latest.click()
    time.evaluate("t=>t.value='2026-12-08T08:29'")
    export.click()
    expect(export).to_be_disabled()
    assert not panel.locator("option,a,table,svg").count()
    print(width, "trade network and 7 CSV comparisons passed", flush=True)


def main():
    origin = sys.argv[1].rstrip("/") + "/"
    if urlsplit(origin).hostname != "127.0.0.1":
        raise SystemExit("Use the local loopback issuer report")
    widths = list(map(int, sys.argv[2:])) or [320, 390, 1280, 1440, 1920, 2560, 3440]
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        page = browser.new_page(viewport={"width": widths[0], "height": 960}, service_workers="block")
        errors, downloads, outside = [], [], []
        page.set_default_timeout(45000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("download", lambda item: downloads.append(item.suggested_filename))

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
        panel = page.locator("#published-trade-network")
        panel.locator(":scope > summary").focus()
        page.keyboard.press("Enter")
        expect(panel.get_by_role("status")).to_contain_text("Exhibit 4", timeout=30000)
        outside.clear()
        # A separate, synthetic local-file control must remain private and usable.
        private = dict(reporter="USA", flow="import", start="2024-01-01", end="2024-12-31",
                       product="private-check", edition="test", unit="USD",
                       edges=[dict(partner="CAN", value=437, known="2025-06-01", evidence="private-check",
                                   basis="CIF", confidence="private-check")])
        trade.get_by_label("Trade JSON").set_input_files({
            "name": "private.json", "mimeType": "application/json", "buffer": json.dumps(private).encode()})
        expect(trade).to_contain_text("CAN → USA")
        for i, width in enumerate(widths, 1):
            check(page, width)
            assert len(downloads) == i * 7
        expect(trade).to_contain_text("CAN → USA")
        expect(panel).not_to_contain_text("private-check")
        assert not errors and not outside, (errors, len(outside))
        browser.close()


if __name__ == "__main__":
    main()
