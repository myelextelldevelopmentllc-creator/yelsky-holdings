"""Run in Chromium against a loopback issuer report containing BEA 26-56."""
import csv
import json
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check(page, width):
    page.set_viewport_size({"width": width, "height": 960})
    panel = page.locator("#state-quarterly")
    measure = panel.get_by_label("Regional measure")
    date = panel.get_by_label("Regional releases through")
    time = panel.get_by_label("Eastern time")
    query = panel.get_by_label("State or DC")
    order = panel.get_by_label("State order")
    ref = panel.get_by_label("Reference price level")
    grid = panel.get_by_role("region", name="BEA regional comparison")
    status = panel.get_by_role("status")
    export = panel.get_by_role("button", name="Export state series")
    latest = panel.get_by_role("button", name="Latest state releases")
    latest.click()
    measure.select_option("gdp")
    query.fill("")
    order.select_option("high")
    expect(panel.locator("input[type=file]")).to_have_count(0)
    expect(status).to_contain_text("51 of 51")
    expect(status).to_contain_text("2026 Q3 US +4.3%")
    expect(grid.locator("tbody tr").nth(1)).to_contain_text("North Dakota")
    expect(panel).to_contain_text("retains +2.1%")
    expect(grid.locator("tbody tr")).to_have_count(52)

    def capture(periods, count):
        with page.expect_download() as pending:
            export.click()
        with pending.value.path().open(encoding="utf-8-sig", newline="") as stream:
            rows = list(csv.DictReader(stream))
        screen = panel.evaluate("""p=>({
          lines:Array.from(p.querySelector("tbody").rows,r=>Array.from(r.cells,c=>c.innerText.trim())),
          links:Array.from(p.querySelectorAll("a"),a=>a.href),
          safe:Array.from(p.querySelectorAll("a")).every(a=>a.target==="_blank" && a.rel==="noopener noreferrer"),
          fit:p.scrollWidth<=p.clientWidth+2 && document.documentElement.scrollWidth<=innerWidth+2,
          nums:Array.from(p.querySelectorAll("tbody td:nth-child(n+3)")).every(c=>c.scrollWidth<=c.clientWidth+1)
        })""")
        assert screen["fit"] and screen["nums"] and screen["safe"], (width, screen["fit"], screen["nums"])
        assert len(rows) == count * periods and "private-check" not in str(rows)
        assert len(screen["lines"]) == count + 1 and screen["lines"][0][0] == "US"
        known = date.input_value()+"T"+time.input_value()
        for i, row in enumerate(rows):
            place, j = divmod(i, periods)
            line = screen["lines"][place+1]
            values = list(row.values())
            assert line[:2] == values[:2]
            assert float(values[4]) == float(line[2+j])
            assert float(values[5]) == float(screen["lines"][0][2+j])
            assert float(values[6]) == round(float(values[4])-float(values[5]), 1)
            assert row["BEA source"] in screen["links"]
            assert row["Known through ET"] == known and row["Published Eastern"][:16] <= known
            if j == periods-1:
                assert float(values[6]) == float(line[2+periods])
                if "Price difference %" in row:
                    assert float(row["Price difference %"]) == float(line[-1])
        return rows

    assert capture(4, 51)[3]["Gap pp"] == "4.5"
    if width <= 390:
        grid.focus()
        page.keyboard.press("ArrowRight")
        page.wait_for_function("document.querySelector('#state-quarterly [role=region]').scrollLeft>0")
    query.fill("KS")
    measure.select_option("income")
    expect(ref).to_be_hidden()
    expect(panel).to_contain_text("2026 Q1 and Q2")
    assert capture(4, 1)[3]["% change SAAR"] == "0.1"
    date.fill("2026-12-23")
    time.fill("08:29")
    expect(panel).not_to_contain_text("2026 Q3")
    assert "gdp3q26" not in panel.inner_html()
    time.fill("08:30")
    expect(status).to_contain_text("2026 Q3")
    measure.select_option("realPce")
    query.fill("")
    expect(grid.locator("tbody tr").nth(1)).to_contain_text("Florida")
    expect(panel).to_contain_text("2021–2024")
    expect(panel).to_contain_text("2009–2024")
    expect(panel).to_contain_text("discontinued")
    rows = capture(2, 51)
    assert rows[1]["Annual % change"] == "5.6"
    assert rows[1]["BEA source"].endswith("rpp1226.pdf#page=1")
    assert "metro" in rows[0]["Coverage and revisions"]
    assert next(r for r in rows if r["State"] == "SD" and r["Year"] == "2025")["Annual % change"] == "0"
    query.fill("DC")
    measure.select_option("realIncome")
    date.fill("2026-12-10")
    time.fill("08:29")
    assert "rpp1226" not in panel.inner_html() and "2009–2024" not in panel.inner_text()
    first = capture(1, 1)
    assert first[0]["Annual % change"] == "4.6" and "2009–2024" not in str(first)
    time.fill("08:30")
    assert capture(2, 1)[1]["Annual % change"] == "2.5"
    measure.select_option("rpp")
    expect(ref).to_be_visible()
    ref.select_option("CA")
    query.fill("")
    order.select_option("low")
    expect(grid.locator("tbody tr").nth(1)).to_contain_text("Arkansas")
    expect(panel).to_contain_text("cannot measure local inflation")
    prices = capture(2, 51)
    assert prices[1]["RPP index"] == "86.1" and prices[1]["Comparison index"] == "111.3"
    assert prices[1]["Price difference %"] == "-22.6" and prices[1]["Gap index points"] == "-13.9"
    query.fill("unknown")
    expect(export).to_be_disabled()
    query.fill("DC")
    date.fill("2026-02-19")
    expect(grid).to_be_visible()
    # A silent form reset must not export the previous result.
    time.evaluate("t=>t.value='08:29'")
    export.click()
    expect(status).to_contain_text("No archived")
    expect(panel.locator("table,a")).to_have_count(0)
    expect(export).to_be_disabled()
    date.fill("2026-03-08")
    time.fill("02:20")
    expect(status).to_contain_text("daylight saving gap")
    expect(export).to_be_disabled()
    print(width, "all five measures and six CSV reconciliations passed", flush=True)


def main():
    origin = sys.argv[1].rstrip("/") + "/"
    if urlsplit(origin).hostname != "127.0.0.1":
        raise SystemExit("Use a loopback issuer report")
    widths = list(map(int, sys.argv[2:])) or [320, 390, 1280, 1440, 1920, 2560, 3440]
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        page = browser.new_page(viewport={"width": widths[0], "height": 960}, service_workers="block")
        errors, downloads, outside = [], [], []
        page.set_default_timeout(45000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("download", lambda d: downloads.append(d.suggested_filename))

        def local(route):
            if route.request.url.startswith(origin):
                return route.continue_()
            outside.append(route.request.url)
            route.abort()

        page.route("**/*", local)
        page.goto(origin+"#desk", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady===true")
        page.get_by_role("button", name="MACRO · Economy", exact=True).click()
        private = page.locator("#economic-accounts > details").filter(has=page.get_by_label("Aggregate JSON"))
        packet = dict(analysis="Regional purchasing power", definition="Synthetic private check", priceBase="2025",
                      rows=[dict(area="private-check", category="private", year=2025, rpp=100, discontinued=False,
                                 realIncome=1, realPce=1, known="2026-03-01", source="private-check")])
        private.get_by_label("Aggregate JSON").set_input_files({
            "name": "private.json", "mimeType": "application/json", "buffer": json.dumps(packet).encode()})
        expect(private).to_contain_text("private-check")
        panel = page.locator("#state-quarterly")
        panel.locator(":scope > summary").focus()
        page.keyboard.press("Enter")
        expect(panel.get_by_role("status")).to_contain_text("51 of 51", timeout=30000)
        outside.clear()
        for i, width in enumerate(widths, 1):
            check(page, width)
            assert len(downloads) == i*6
        expect(private).to_contain_text("private-check")
        expect(panel).not_to_contain_text("private-check")
        assert not errors and not outside, (errors, len(outside))
        browser.close()


if __name__ == "__main__":
    main()
