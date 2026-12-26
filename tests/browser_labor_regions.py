"""Check BLS national and regional scopes in a local December report."""
import csv
import json
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def review(page, width):
    page.set_viewport_size({"width": width, "height": 960})
    panel = page.locator("#release-analysis")
    chart = panel.locator("#bls-series")
    areas = chart.get_by_role("list", name="BLS regional estimates")
    date = panel.get_by_label("Known through", exact=True)
    clock = panel.get_by_label("BLS time ET")
    cursor = chart.get_by_label("BLS observation", exact=True)
    unit = chart.get_by_label("BLS value")
    group = panel.get_by_label("BLS industry")
    place = panel.get_by_label("BLS region", exact=True)
    measure = chart.get_by_label("BLS measure")
    search = panel.get_by_label("Find rows")
    selected = panel.locator("tbody tr[aria-current=true]")
    reset = panel.get_by_role("button", name="Restore BLS defaults")

    def fits():
        assert panel.evaluate("""p=>document.documentElement.scrollWidth<=innerWidth+1 &&
          p.scrollWidth<=p.clientWidth+1 && [...p.querySelectorAll('button, input, select, [role=listitem]')]
          .filter(x=>x.getClientRects().length).every(x=>x.getBoundingClientRect().right<=innerWidth+1 &&
          (x.getAttribute('role')!=='listitem'||x.scrollWidth<=x.clientWidth+1))"""), width

    def capture(name):
        with page.expect_download() as download:
            panel.get_by_role("button", name="Export BLS " + name, exact=True).click()
        with download.value.path().open(encoding="utf-8-sig", newline="") as f:
            rows = list(csv.DictReader(f))
        assert rows and "private-check" not in str(rows)
        for r in rows:
            assert r["Area"] == "US" and r["Adjustment"] == "SA"
            if r["Source"]:
                assert r["Source"].startswith("https://www.bls.gov/news.release/archives/jolts_")
                assert r["Issued ET"] <= r["Known through ET"]
            assert ("District of Columbia" in r["Region members"]) == (r["Geography"] == "South")
        return rows

    def cross_section(levels, rates, expected):
        rows = capture("regions")
        assert [r["Geography"] for r in rows] == ["United States", "Northeast", "South", "Midwest", "West"]
        assert all(r["Group"] == "Total nonfarm" for r in rows)
        assert [int(r["Level (000s)"]) for r in rows] == levels
        assert [float(r["Rate %"]) for r in rows] == rates
        assert sum(levels[1:]) - levels[0] == expected
        assert all(int(r["Regions less US (000s)"]) == expected for r in rows)
        assert len({(r["Issued ET"], r["BLS table"], r["Month"], r["Source"]) for r in rows}) == 1
        assert cursor.input_value() == rows[0]["Month"]
        assert rows[0]["Source"] == chart.locator("a").first.get_attribute("href")
        cards = areas.get_by_role("listitem").all_inner_texts()
        for card, r in zip(cards, rows, strict=True):
            assert r["Geography"] in card
            assert f'{int(r["Level (000s)"]):,} thousand' in card and r["Rate %"] + "%" in card
        fits()
        return rows

    reset.click()
    assert date.input_value() >= "2026-12-01" and clock.input_value() == "23:59"
    expect(group).to_have_value("Total nonfarm")
    expect(place).to_have_value("United States")
    assert place.locator("option").count() == 5 and group.locator("option").count() == 28
    cross_section([7739, 1253, 3050, 1539, 1897], [4.6, 4.2, 4.8, 4.4, 4.9], 0)
    group.select_option("Manufacturing")
    expect(areas).to_have_count(0)
    expect(chart).to_contain_text("Manufacturing · Openings")
    expect(selected.locator("td").nth(3)).to_have_text("543")
    search.fill("Openings")
    sector = capture("rows")
    assert len(sector) == 10 and all(r["Group"] == "Manufacturing" for r in sector)
    assert all(r["Geography"] == "United States" and not r["Region members"] for r in sector)
    assert sector[1]["First level (000s)"] == "584" and sector[1]["Level (000s)"] == "570"
    place.focus()
    page.keyboard.press("End")
    expect(place).to_have_value("West")
    expect(group).to_be_disabled()
    expect(group).to_have_value("Total nonfarm")
    expect(search).to_have_value("")
    expect(chart).to_contain_text("United States · West · Total nonfarm")
    expect(chart).to_contain_text("Alaska")
    expect(chart).not_to_contain_text("Manufacturing")
    cursor.select_option("2026-09")
    expect(selected.locator("td").nth(3)).to_have_text("1,804")
    expect(selected.locator("td").nth(7)).to_have_text("1,870")
    revised = cross_section([7525, 1272, 2880, 1568, 1804], [4.5, 4.3, 4.6, 4.5, 4.6], -1)
    assert revised[0]["Issued ET"] == "2026-12-01T10:00-05:00" and revised[0]["Status"] == "Revised"
    date.fill("2026-12-01")
    clock.fill("09:59")
    prior = cross_section([7523, 1281, 2747, 1625, 1870], [4.5, 4.3, 4.4, 4.6, 4.8], 0)
    assert prior[0]["Status"] == "Preliminary"
    assert "jolts_12012026" not in panel.inner_html() + str(prior)
    clock.fill("10:00")
    place.select_option("South")
    expect(chart).to_contain_text("District of Columbia")
    measure.select_option("Quits")
    unit.select_option("rate")
    cursor.select_option("2026-10")
    cross_section([3300, 466, 1420, 700, 714], [2.1, 1.6, 2.4, 2.1, 1.9], 0)
    years = capture("series")
    assert all(r["Measure"] == "Quits" and r["Geography"] == "South" for r in years)
    assert years[9]["Value"] == "2.4" and years[9]["BLS table"] == "Table 4"
    assert not years[10]["Value"]
    place.select_option("Midwest")
    expect(chart).to_contain_text("North Dakota")
    expect(chart).not_to_contain_text("District of Columbia")
    expect(selected.locator("td").nth(3)).to_have_text("700")
    place.select_option("Northeast")
    expect(chart).to_contain_text("Vermont")
    expect(selected.locator("td").nth(3)).to_have_text("466")
    cursor.select_option("2026-11")
    expect(areas).to_have_count(0)
    expect(chart.get_by_role("button", name="Export BLS regions")).to_have_count(0)
    place.select_option("United States")
    expect(group).to_be_enabled()
    expect(group).to_have_value("Manufacturing")
    expect(areas).to_have_count(0)
    group.select_option("Information")
    measure.select_option("Other")
    cursor.select_option("2026-10")
    expect(chart).to_contain_text("2026-10 · 0.0%")
    expect(selected.locator("td").nth(3)).to_have_text("1")
    estimates = capture("series")
    assert estimates[9]["Value"] == "0.0" and estimates[9]["Status"] == "Preliminary"
    assert not estimates[10]["Value"]
    fits()
    group.select_option("Transportation, warehousing, and utilities")
    fits()
    reset.click()
    place.select_option("South")
    date.fill("2026-03-12")
    assert not panel.locator("a,svg,tbody,[role=listitem]").count()
    expect(chart).to_be_hidden()
    reset.click()
    expect(group).to_be_enabled()
    expect(place).to_have_value("United States")


def main():
    url = sys.argv[1].rstrip("/") + "/"
    if urlsplit(url).hostname != "127.0.0.1" or urlsplit(url).scheme != "http":
        raise SystemExit("Use a loopback issuer report")
    widths = list(map(int, sys.argv[2:])) or [320, 390, 1280, 1440, 1920, 2560, 3440]
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        page = browser.new_page(viewport={"width": widths[0], "height": 960}, service_workers="block",
                                timezone_id="America/Los_Angeles")
        page.set_default_timeout(45000)
        errors, downloads, outside = [], [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("download", lambda item: downloads.append(item.suggested_filename))

        def block(route):
            if route.request.url.startswith(url):
                return route.continue_()
            outside.append(route.request.url)
            route.abort()

        page.route("**/*", block)
        page.goto(url+"#desk", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady===true")
        page.get_by_role("button", name="MACRO · Economy", exact=True).click()
        panel = page.locator("#release-analysis")
        panel.locator("summary").first.click()
        compare = panel.get_by_role("button", name="BLS release comparisons", exact=True)
        compare.click()
        outside.clear()
        for index, width in enumerate(widths, 1):
            review(page, width)
            assert len(downloads) == index * 7
            print("Passed", width, "seven downloads", flush=True)
        place = panel.get_by_label("BLS region", exact=True)
        place.select_option("Northeast")
        private = dict(analysis="JOLTS revisions", definition="private-check", adjustment="SA",
                       rows=[dict(area="US", category="Example", period="2025-06", issued="2025-07-30",
                                  known="2025-07-31", source="Synthetic", Openings=[100, 2.0],
                                  Hires=[75, 1.5], Separations=[50, 1], Quits=[20, 0.4],
                                  Layoffs=[20, 0.4], Other=[10, 0.2])])
        panel.locator('input[type="file"]').set_input_files({
            "name": "synthetic.json", "mimeType": "application/json", "buffer": json.dumps(private).encode()})
        expect(panel).to_contain_text("private-check")
        expect(place).to_be_hidden()
        assert not panel.locator("a,svg,[role=listitem]").count()
        compare.click()
        expect(place).to_have_value("United States")
        expect(panel).not_to_contain_text("private-check")
        assert not errors and not outside, (errors, len(outside))
        browser.close()


if __name__ == "__main__":
    main()
