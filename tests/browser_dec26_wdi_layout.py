"""Check real WDI numbers at narrow widths and beside the Graphite inspector.

Supply the loopback URL and --archive PATH to the unpacked December publication.
"""
import argparse
import csv
import json
import math
from pathlib import Path
import re
import shutil

from playwright.sync_api import expect, sync_playwright


DESKTOP = (1280, 1440, 1920, 2560, 3440)
GDP = "NY.GDP.MKTP.CD"
EXPORTS, IMPORTS = "TX.VAL.MRCH.CD.WT", "TM.VAL.MRCH.CD.WT"

# Measure the number itself. A unit may wrap independently and a tall cell
# may simply have a long label in another column of the same row.
MEASURE = r"""root => {
    const results = [];
    for (const table of root.querySelectorAll("table")) {
        if (!table.getBoundingClientRect().width) continue;
        const host = table.parentElement;
        const item = {name:table.getAttribute("aria-label"), numbers:0, ids:0, broken:0, reachable:true};
        if (host.scrollWidth > host.clientWidth + 1) {
            host.scrollLeft = host.scrollWidth;
            item.reachable = ["scroll", "auto"].includes(getComputedStyle(host).overflowX)
                && host.scrollLeft + host.clientWidth >= host.scrollWidth - 1;
            host.scrollLeft = 0;
        }
        for (const cell of table.querySelectorAll("tbody td")) {
            const numeric = /^([+\-−]?\d[\d,]*(?:\.\d+)?)(?:\s*(?:pp|%|persons))?$/.exec(cell.textContent);
            const match = numeric || /^(\d{4}-\d\d-\d\d|[A-Z]{3}|[A-Z]+(?:\.[A-Z0-9]+)+)$/.exec(cell.textContent);
            if (!match) continue;
            if (numeric) item.numbers++;
            else item.ids++;
            const range = document.createRange();
            const text = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT).nextNode();
            if (text && text.length >= match[1].length) {
                range.setStart(text, 0);
                range.setEnd(text, match[1].length);
            } else range.selectNodeContents(cell);
            const box = cell.getBoundingClientRect();
            const rects = Array.from(range.getClientRects()).filter(r => r.width > 0);
            const lines = new Set(rects.map(r => Math.round(r.top)));
            if (lines.size !== 1 || rects.some(r => r.left < box.left - 1 || r.right > box.right + 1)) {
                item.broken++;
                item.example ??= match[1];
            }
        }
        if (item.numbers) results.push(item);
    }
    return results;
}"""


def load(page, url, root):
    page.goto(url)
    with page.expect_response(url + "world-indicators.json") as request:
        page.get_by_role("button", name="MACRO · Economy", exact=True).click()
    response = request.value
    assert response.status == 200 and response.body() == (root / "world-indicators.json").read_bytes()
    expect(page.locator("#economy-status")).to_contain_text("21600 unique annual observations", timeout=45000)
    for field, value in (("indicator", GDP), ("year", "2025"), ("country-a", "USA"), ("country-b", "CAN"),
                         ("profile-year", "2025"), ("profile-span", "3"), ("trend-indicator", GDP),
                         ("screen-series-0", GDP)):
        page.locator("#economy-" + field).select_option(value)
    page.locator("#economy-screen-value-0").fill("0")
    page.locator("#economy-screen-run").click()
    page.get_by_role("button", name="Compare published indicators", exact=True).click()
    for selector in ("#economy-profile-receipts", "#merchandise-history", "#trade-baseline", "#economy-trend details"):
        page.locator(selector + " > summary").click()
    expect(page.locator("#economy-coverage")).to_contain_text("2026-12-16")
    expect(page.locator("#economy-profile-table")).to_contain_text("30,769,700,000,000")
    expect(page.locator("#merchandise-balances")).to_contain_text("2,179,891,000,000")


def exports(page, root, out):
    def download(selector):
        with page.expect_download() as event:
            page.locator(selector).click()
        if out:
            event.value.save_as(out / event.value.suggested_filename)
        with event.value.path().open(encoding="utf-8-sig", newline="") as stream:
            return list(csv.DictReader(stream, strict=True))

    countries = ("USA", "CAN")
    records = json.loads((root / "world-indicators.json").read_text())
    raw = {(r["countryiso3code"], r["indicator"]["id"], r["date"]): r["value"]
           for metadata, rows in records for r in rows if r["countryiso3code"] in countries}
    # The cohort reader now displays both update dates and the WDI series
    # on every line. Verify all thirty extra cells against the archived
    # publisher metadata before measuring them at every viewport.
    series_ids = {"NY.GDP.MKTP.KD.ZG", "FP.CPI.TOTL.ZG", "SL.UEM.TOTL.ZS",
                  "SP.POP.TOTL", "BN.CAB.XOKA.GD.ZS"}
    cohort = page.locator('#country-fundamentals table[aria-label="Annual WDI changes"]')
    labels = cohort.locator("thead th").all_text_contents()
    assert labels[-3:] == ["Start update", "End update", "WDI series"]
    updates = {(r["countryiso3code"], r["indicator"]["id"], r["date"]): meta["lastupdated"]
               for meta, items in records for r in items if r["countryiso3code"] in countries}
    values = cohort.locator("tbody tr").evaluate_all("rs => rs.map(r => Array.from(r.cells,c=>c.textContent))")
    expected = {(c, key) for c in countries for key in series_ids}
    assert len(values) == len(expected) == 10
    for row in values:
        country, key = row[0], row[-1]
        expected.remove((country, key))
        assert row[-3:-1] == [updates[country, key, year] for year in labels[3:5]]
    assert not expected
    comparison = download("#economy-profile-export")
    pairs = {(c, series) for c, series, year in raw}
    assert len(comparison) == len(pairs) == 20
    assert {(r["economy"], r["indicator"]) for r in comparison} == pairs
    for r in comparison:
        country, series = r["economy"], r["indicator"]
        start, end = (raw[country, series, year] for year in ("2022", "2025"))
        assert (r["start_year"], r["end_year"]) == ("2022", "2025")
        assert r["start_updated"] == r["end_updated"] == "2026-12-16"
        assert r["url"] == "https://data.worldbank.org/indicator/" + series
        assert float(r["start_value"]) == start
        if end is None:
            assert r["end_value"] == r["change"] == "" and r["status"] == "End unreported"
            continue
        assert float(r["end_value"]) == end and r["status"] == "Comparable"
        level = series in (GDP, "NY.GDP.PCAP.CD", "SP.POP.TOTL", IMPORTS, EXPORTS)
        assert r["change_unit"] == ("%" if level else "pp")
        change = (end / start - 1) * 100 if level else end - start
        assert math.isclose(float(r["change"]), change, rel_tol=1e-12, abs_tol=1e-12)

    trade = download("#merchandise-export")
    assert len(trade) == 20
    for r, (c, year) in zip(trade, ((c, str(y)) for c in countries for y in range(2025, 2015, -1)), strict=True):
        assert (r["economy"], r["year"], r["pairing"]) == (c, year, "Matched")
        x, m = raw[c, EXPORTS, year], raw[c, IMPORTS, year]
        assert (float(r["exports_usd"]), float(r["imports_usd"])) == (x, m)
        assert (float(r["balance_usd"]), float(r["total_usd"])) == (x - m, x + m)
    print("Reconciled 20 profile and 20 merchandise rows with the WDI archive", flush=True)


def keyboard_pan(page):
    # The disclosure's export button precedes the input table in the tab order.
    page.locator("#economy-profile-export").focus()
    page.keyboard.press("Tab")
    host = page.get_by_role("group", name="Country comparison inputs and sources", exact=True)
    expect(host).to_be_focused()
    assert host.evaluate("el => el.scrollWidth > el.clientWidth && el.scrollLeft === 0")
    page.keyboard.press("ArrowRight")
    expect(host).not_to_have_js_property("scrollLeft", 0)
    expect(host).to_be_focused()
    assert page.evaluate("window.scrollX === 0")


def layouts(page, out):
    failures = []
    root = page.locator("#global-economy")
    for docked, widths in ((False, (320, 390, 600, 768, *DESKTOP)), (True, DESKTOP)):
        if docked:
            page.locator("#shell-inspect").click()
            page.locator("#shell-dock").select_option("right")
            page.locator("#shell-size").press("End")
            expect(page.locator("#shell-size")).to_have_value("42")
        for width in widths:
            page.set_viewport_size({"width": width, "height": 900})
            if docked:
                inspector = page.locator("#shell-inspector")
                expect(inspector).to_be_visible()
                box = root.bounding_box()
                assert box["x"] + box["width"] <= inspector.bounding_box()["x"] + 1
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            tables = root.evaluate(MEASURE)
            total = sum(t["numbers"] for t in tables)
            ids = sum(t["ids"] for t in tables)
            changes, = (t for t in tables if t["name"] == "Annual WDI changes")
            assert changes["ids"] == 10 * 4  # ISO3, two vintage dates, series
            assert (len(tables), total, ids) == (10, 942, 614 + 30), (width, tables)
            broken = sum(t["broken"] for t in tables)
            label = "inspector" if docked else "standard"
            print(width, label, total, "numbers,", ids, "IDs and dates,", broken, "split or clipped", flush=True)
            if out and width in (320, 390, 1280, 1440):
                for selector in ("profile-table", "profile-receipts"):
                    page.locator("#economy-" + selector).screenshot(path=out / f"{selector}-{label}-{width}.png")
            for table in tables:
                if table["broken"] or not table["reachable"]:
                    failures.append((width, docked, table))
            if not broken and (width == 320 or (width == 1280 and docked)):
                keyboard_pan(page)
                print(width, label, "Tab and ArrowRight panned the table with focus retained", flush=True)
    assert not failures, (len(failures), "affected tables across layouts", failures[:3])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--out", type=Path, help="Optional local screenshots and CSV copies")
    args = parser.parse_args()
    if not re.fullmatch(r"http://127\.0\.0\.1:\d+/?", args.url):
        parser.error("Supply the loopback HTTP server root")
    url = args.url.rstrip("/") + "/"
    if args.out:
        args.out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        page = browser.new_page(viewport={"width": 1440, "height": 900}, service_workers="block")
        page.set_default_timeout(45000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
        page.route_web_socket("**/*", lambda socket: socket.close())
        load(page, url, args.archive)
        exports(page, args.archive, args.out)
        layouts(page, args.out)
        assert not errors, errors
        browser.close()
