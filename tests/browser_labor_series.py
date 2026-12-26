"""Exercise an eligible December issuer report. Only local requests can leave Chromium."""
import csv
import json
import math
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def verify(page, width):
    page.set_viewport_size({"width": width, "height": 960})
    panel = page.locator("#release-analysis")
    series = panel.locator("#bls-series")
    group = panel.get_by_label("BLS industry", exact=True)
    date = panel.get_by_label("Known through", exact=True)
    clock = panel.get_by_label("BLS time ET", exact=True)
    search = panel.get_by_label("Find rows", exact=True)
    measure = panel.get_by_label("BLS measure", exact=True)
    unit = panel.get_by_label("BLS value", exact=True)
    first = panel.get_by_label("BLS first month", exact=True)
    last = panel.get_by_label("BLS last month", exact=True)
    cursor = panel.get_by_label("BLS observation", exact=True)
    reset = panel.get_by_role("button", name="Restore BLS defaults")
    jump = panel.get_by_role("button", name="Show BLS row")
    selected = panel.locator('tbody tr[aria-current=true]')
    rows = panel.locator("tbody tr")

    def capture(name="series"):
        with page.expect_download() as download:
            panel.get_by_role("button", name="Export BLS " + name, exact=True).click()
        with download.value.path().open(encoding="utf-8-sig", newline="") as f:
            data = list(csv.DictReader(f))
        assert "private-check" not in str(data)
        for row in data:
            assert row["Area"] == "US" and row["Adjustment"] == "SA"
            if row["Source"]:
                assert row["Source"].startswith("https://www.bls.gov/news.release/archives/jolts_")
                assert row["Issued ET"] <= row["Known through ET"]
            if row["First source"]:
                assert row["First issued ET"] < row["Issued ET"]
        return data

    def geometry(data):
        values = [float(r["Value"]) for r in data if r["Value"]]
        lo, hi = min(values), max(values)
        graph = series.evaluate("""root=>{
          const svg=root.querySelector('svg'), box=svg.getBoundingClientRect();
          const point=c=>({x:c.cx.baseVal.value,y:c.cy.baseVal.value,label:c.textContent});
          return {
            points:Object.fromEntries(Array.from(svg.querySelectorAll('circle'),c=>[c.dataset.month,point(c)])),
            gaps:Array.from(svg.querySelectorAll('line[data-gap]'),l=>l.dataset.gap),
            segments:Array.from(svg.querySelectorAll('line[data-from]'),l=>[l.dataset.from,l.dataset.to]),
            width:box.width, fits:box.right<=innerWidth+1 && root.scrollWidth<=root.clientWidth+1 &&
              document.documentElement.scrollWidth<=innerWidth+1,
            safe:Array.from(root.querySelectorAll('a')).every(a=>a.target==='_blank' &&
              a.rel==='noopener noreferrer' && a.hostname==='www.bls.gov')
          }
        }""")
        assert graph["fits"] and graph["safe"] and graph["width"] > 0
        assert graph["gaps"] == [r["Month"] for r in data if not r["Value"]]
        assert len(graph["points"]) == len(values)
        expected = []
        for i, row in enumerate(data):
            if row["Value"]:
                point = graph["points"][row["Month"]]
                value = float(row["Value"])
                x = 0.5 if len(data) == 1 else 0.05 + 0.90 * i / (len(data) - 1)
                assert math.isclose(point["x"], x * graph["width"], abs_tol=0.1)
                y = 74 if lo == hi else 134 - 120 * (value - lo) / (hi - lo)
                assert math.isclose(point["y"], y, abs_tol=0.1)
                assert all(row[key] in point["label"] for key in ("Month", "Status", "Issued ET"))
                if i and data[i-1]["Value"]:
                    expected.append([data[i-1]["Month"], row["Month"]])
        assert graph["segments"] == expected

    reset.click()
    assert date.input_value() == date.get_attribute("max")
    assert date.input_value() >= "2026-12-01"
    expect(series).to_contain_text("United States · Total nonfarm · Openings · thousands")
    expect(series).to_contain_text("Monthly · Seasonally adjusted")
    expect(panel).to_contain_text("60 / 60 rows")
    expect(clock).to_have_value("23:59")
    assert rows.count() == 20
    data = capture()
    geometry(data)
    assert data[8]["Value"] == "7525" and data[8]["First value"] == "7523"
    assert data[9]["Value"] == "7739" and data[9]["Status"] == "Preliminary"
    assert len(data) == 11 and not data[10]["Value"] and not data[10]["Source"]
    cursor.focus()
    page.keyboard.press("Home")
    expect(cursor).to_have_value("2026-01")
    expect(selected).to_contain_text("7,240")
    jump.click()
    expect(selected).to_be_focused()
    series.locator('circle[data-month="2026-09"]').click()
    expect(cursor).to_have_value("2026-09")
    expect(selected).to_contain_text("7,525")
    expect(series).to_contain_text("Revision +2 thousand")
    unit.select_option("rate")
    expect(cursor).to_have_value("2026-09")
    expect(series).to_contain_text("Revision 0.0 percentage points")
    unit.select_option("level")
    cursor.select_option("2026-11")
    expect(selected).to_have_count(0)
    expect(jump).to_be_disabled()
    assert series.locator("a").count() == 0

    date.fill("2026-12-01")
    clock.fill("09:59")
    before = capture()
    geometry(before)
    assert before[8]["Value"] == "7523" and before[8]["Status"] == "Preliminary"
    assert before[8]["Issued ET"] == "2026-11-03T10:00-05:00"
    assert all(not r["Source"] for r in before[9:])
    assert "jolts_12012026" not in panel.inner_html() + str(before)
    clock.fill("10:00")
    measure.select_option("Quits")
    unit.select_option("rate")
    first.select_option("2026-08")
    last.select_option("2026-10")
    expect(rows).to_have_count(3)
    panel.get_by_role("button", name="Release history", exact=True).click()
    expect(rows).to_have_count(5)
    rates = capture()
    geometry(rates)
    assert [r["Value"] for r in rates] == ["1.9", "2.2", "2.1"]
    assert rates[1]["First value"] == "2.1" and rates[1]["Revision"] == "0.1"
    assert rates[1]["Revision unit"] == "percentage points" and rates[1]["BLS table"] == "Table 4"
    assert rates[1]["Known through ET"] == rates[1]["Issued ET"] == "2026-12-01T10:00-05:00"
    cursor.select_option("2026-09")
    expect(selected).to_contain_text("Revised")
    expect(series).to_contain_text("Revision +0.1 percentage points")
    history = capture("rows")
    assert len(history) == 5 and all(r["Measure"] == "Quits" for r in history)
    assert history[1]["Status"] == "Revised" and history[2]["Status"] == "Preliminary"
    search.fill("Preliminary")
    expect(rows).to_have_count(3)
    expect(series.locator("circle")).to_have_count(1)
    expect(series).to_contain_text("Latest estimate excluded by search")
    group.select_option("Federal")
    measure.select_option("Openings")
    cursor.select_option("2026-09")
    expect(search).to_have_value("")
    expect(selected.locator("td").nth(3)).to_have_text("97")
    expect(series).to_contain_text("Revision -0.2 percentage points")
    last.select_option("2026-07")
    expect(panel).to_contain_text("chronological order")
    assert panel.locator("svg,tbody,a").count() == 0

    reset.click()
    measure.select_option("Openings")
    unit.select_option("rate")
    search.fill("4.5")
    filtered = capture()
    geometry(filtered)
    assert [r["Month"] for r in filtered if r["Value"]] == ["2026-05", "2026-09"]
    assert not series.locator("line[data-from]").count()
    reset.click()
    date.fill("2026-03-13")
    clock.fill("09:59")
    expect(panel).to_contain_text("No archived BLS release")
    assert not panel.locator("svg,tbody,a").count()
    clock.fill("10:00")
    debut = capture()
    geometry(debut)
    assert debut[0]["Value"] == "6946" and debut[0]["Issued ET"] == "2026-03-13T10:00-04:00"
    assert not debut[1]["Value"]
    date.fill("2026-03-08")
    clock.fill("02:30")
    expect(panel).to_contain_text("daylight saving gap")
    assert not panel.locator("svg,tbody,a").count()
    reset.click()
    expect(group).to_have_value("Total nonfarm")
    expect(measure).to_have_value("")
    expect(unit).to_have_value("level")
    expect(panel).to_contain_text("60 / 60 rows")


def main():
    url = sys.argv[1].rstrip("/") + "/"
    if urlsplit(url).hostname != "127.0.0.1" or urlsplit(url).scheme != "http":
        raise SystemExit("Supply a loopback issuer report")
    widths = list(map(int, sys.argv[2:])) or [320, 390, 1280, 1440, 1920, 2560, 3440]
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        page = browser.new_page(viewport={"width": widths[0], "height": 960}, service_workers="block",
                                timezone_id="Asia/Tokyo")
        page.set_default_timeout(45000)
        errors, downloads, attempts = [], [], []
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.on("download", lambda event: downloads.append(event.suggested_filename))

        def local(route):
            if route.request.url.startswith(url):
                return route.continue_()
            attempts.append(route.request.url)
            route.abort()

        page.route("**/*", local)
        page.goto(url + "#desk", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady===true")
        page.get_by_role("button", name="MACRO · Economy", exact=True).click()
        panel = page.locator("#release-analysis")
        panel.locator("summary").first.click()
        compare = panel.get_by_role("button", name="BLS release comparisons", exact=True)
        compare.click()
        attempts.clear()
        for index, width in enumerate(widths, 1):
            verify(page, width)
            assert len(downloads) == index * 6
            print("Passed", width, "six downloads", flush=True)

        # Optional private mode must remove all public charts, links and exports.
        private = dict(analysis="JOLTS revisions", definition="private-check", adjustment="SA",
                       rows=[dict(area="US", category="Example", period="2025-06", issued="2025-07-30",
                                  known="2025-07-31", source="Synthetic", Openings=[100, 2.0],
                                  Hires=[75, 1.5], Separations=[50, 1], Quits=[20, 0.4],
                                  Layoffs=[20, 0.4], Other=[10, 0.2])])
        panel.locator('input[type="file"]').set_input_files({
            "name": "synthetic.json", "mimeType": "application/json", "buffer": json.dumps(private).encode()})
        expect(panel).to_contain_text("private-check")
        expect(panel.locator("#bls-series")).to_be_hidden()
        assert not panel.locator("a,svg").count()
        expect(panel.get_by_role("button", name="Export BLS series")).to_have_count(0)
        compare.click()
        expect(panel.locator("#bls-series")).to_be_visible()
        expect(panel).not_to_contain_text("private-check")
        assert panel.locator('input[type="file"]').input_value() == ""
        assert not errors and not attempts, (errors, len(attempts))
        browser.close()


if __name__ == "__main__":
    main()
