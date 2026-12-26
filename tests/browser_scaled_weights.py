"""Reweight the unchanged Dec 25 publication in a local browser, including tie cutoffs."""
import argparse
import csv
from decimal import Decimal
import json
import re
import shutil

from playwright.sync_api import expect, sync_playwright

WIDTHS = (1440, 1280, 1920, 2560, 3440, 320, 390)
ASCENDING = (1, 2, 3, 4, 5)
DESCENDING = ASCENDING[::-1]
UNIFORM = (1,) * 5
SNAPSHOT = "ef9e15bdc4956ffe110902e1a16c15936619fc7898cbc3fbdf1df49232f4bc74"


def check(browser, url, width):
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
    page.route_web_socket("**/*", lambda ws: ws.close())
    page.set_default_timeout(25000)
    page.goto(url)
    page.wait_for_function("window.yelskyReportReady===true", timeout=90000)
    assert page.request.get(url + "refresh.json", max_redirects=0).json()["snapshot_id"] == SNAPSHOT
    page.keyboard.press("Control+k")
    command = page.locator("#terminal-command-query")
    command.fill("EQS")
    command.press("Enter")
    form = page.locator("#scan-form")
    form.get_by_text("Customize factor weights", exact=True).click()

    def scan(strategy, weights, scale, query, cutoff, limit):
        form.locator("#scan-strategy").select_option(strategy)
        form.locator("#scan-query").fill(query)
        form.locator("#scan-score").fill(str(cutoff))
        form.locator("#scan-limit").fill(str(limit))
        form.locator("#scan-custom").check()
        fields = form.locator("#scan-weights input")
        entries = {}
        for field, n in zip(fields.all(), weights, strict=True):
            value = n * Decimal(scale)
            entries[field.get_attribute("data-factor")] = float(value)
            field.fill(str(value))
        expect(page.locator("#export-scan")).to_be_disabled()
        form.get_by_role("button", name="Run scan", exact=True).click()
        expect(page.locator("#rows .row-star")).to_have_count(min(limit, 25))
        with page.expect_download() as data:
            page.locator("#export-scan").click()
        with data.value.path().open(encoding="utf-8-sig", newline="") as fp:
            reader = csv.DictReader(fp, strict=True)
            rows = list(reader)
        assert len(reader.fieldnames) == 29 and len(rows) == limit
        for rank, row in enumerate(rows, 1):
            assert row["Snapshot"] == SNAPSHOT and row["Financial cutoff"] == "2026-12-25"
            assert int(row["Rank"]) == rank
            assert json.loads(row["Scan criteria JSON"])["weights"] == entries
        return [(r["Ticker"], Decimal(r["Score"]), r["CIK"]) for r in rows]

    cases = [
        ("quality", UNIFORM, "SNWV", 31, "31", ("1", "5")),
        ("growth", DESCENDING, "SYNA", 51, "51", ("1", "5")),
        ("quality", UNIFORM, "JBL JABIL", 68, "68", (".1", "1")),
        ("growth", UNIFORM, "VMD VIEMED", 68, "68", (".1", "1")),
        ("growth", ASCENDING, "TPR TAPESTRY", 91, "91.93", ("1", "3")),
    ]
    for strategy, base, query, threshold, score, scales in cases:
        one, two = [scan(strategy, base, s, query, threshold, 1) for s in scales]
        assert one == two and one[0][:2] == (query.split()[0], Decimal(score)), (query, one, two)
    short, long = [scan("growth", DESCENDING, s, "", 0, 34) for s in ("1", "5")]
    assert short == long and short[-1][:2] == ("AMBA", Decimal("80.89")), short[-3:]
    pair = scan("growth", DESCENDING, "0.1", "", 0, 35)
    assert pair[:-1] == short and pair[-1][:2] == ("ADSK", Decimal("80.88")), pair[-3:]
    assert not errors, errors
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.close()
    print(width, "five threshold pairs, two rank boundaries and 13 CSVs passed", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--width", type=int, choices=WIDTHS)
    args = parser.parse_args()
    if not re.fullmatch(r"http://127\.0\.0\.1:\d+/?", args.url):
        parser.error("Use a loopback copy of the Dec 25 publication")
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=shutil.which("chromium"))
        for width in WIDTHS:
            if args.width is None or args.width == width:
                check(browser, args.url.rstrip("/") + "/", width)
        browser.close()
