"""Check public filing pairs, signed comparisons and exports in a local SEC report."""
import csv
from decimal import Decimal
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
import shutil
import sys
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from browser_statement_fx import Quiet
from research.report import build_report
from test_research import ResearchTests


def checked_amounts(mode, row):
    if mode == "currency":
        prior = Decimal(row["Prior EUR thousands"]) * 1000
        current = Decimal(row["Current EUR thousands"]) * 1000
        then = Decimal(row["Prior USD per EUR"])
        now = Decimal(row["Current USD per EUR"])
        assert then == Decimal("1.041") and now == Decimal("1.174")
        before = Decimal(row["Prior filed USD thousands"]) * 1000
        after = Decimal(row["Current filed USD thousands"]) * 1000
        assert before - prior * then == Decimal(row["Prior residual USD"])
        assert after - current * now == Decimal(row["Current residual USD"])
        amounts = [(current - prior) * then, current * (now - then),
                   (after - current * now) - (before - prior * then), after - before]
        assert sum(amounts[:3]) == amounts[-1]
        assert amounts == [Decimal(row[k]) for k in (
            "EUR movement at prior rate USD", "Rate effect on current EUR in USD",
            "Residual change USD", "Filed change USD")]
        assert all(row[k].endswith("/R9.htm") for k in ("Earlier Policy", "Later Policy"))
        return [row["Line"], *(f"{int(v):,}" for v in amounts)]
    earlier, recast, prior, current, change = [
        int(row[key]) if row[key] else None for key in (
            "Earlier edition prior", "Prior period reclassification", "Later edition prior",
            "Later edition current", "Annual change")]
    assert row["Currency"] == "EUR"
    assert row["Scale"] == ("1000000" if mode == "nokia" else "1000")
    assert current - prior == change
    if row["Line"] == "Subsidies":
        assert earlier is None and recast is None
    else:
        assert earlier + recast == prior
    values = [earlier, recast]
    if mode == "nokia":
        assert int(row["Prior discontinued sales"]) == -recast
        assert row["Later Reconciliation"].endswith("/R50.htm") and row["Later Policy"].endswith("/R20.htm")
        values.append(-recast)
    values.extend([prior, current, change])
    growth = row["Growth percent"]
    if row["Line"] == "Total less components":
        assert growth == ""
    else:
        assert Decimal(growth) == (Decimal(change * 100) / prior).quantize(Decimal("0.000001"))
    return [row["End"][:4], row["Line"], *("—" if v is None else f"{v:,}" for v in values),
            f"{Decimal(growth):.3f}%" if growth else "—"]


def check(browser, origin, width):
    assert urlsplit(origin).hostname == "127.0.0.1" and origin.endswith("/")
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    errors, outside, downloads = [], [], []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("download", lambda item: downloads.append(item.suggested_filename))
    page.set_default_timeout(15000)

    def intercept(route):
        if route.request.url.startswith(origin):
            return route.continue_()
        outside.append(route.request.url)
        route.abort()

    page.route("**/*", intercept)
    try:
        page.goto(origin + "#identity", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady === true", timeout=45000)
        panel = page.locator("#statement-bridges")
        summary = panel.locator("summary")
        outside.clear()
        summary.focus()
        page.keyboard.press("Enter")
        expect(panel.locator("input[type=file]")).to_have_count(0)
        choice = panel.get_by_label("Comparison", exact=True)
        through = panel.get_by_label("Public through", exact=True)
        mode = panel.get_by_label("Availability", exact=True)
        known = panel.get_by_label("Recorded through", exact=True)
        save = panel.get_by_role("button", name="Export comparison")
        data = panel.get_by_role("region", name="Statement change calculations")
        expect(data.locator("tbody tr")).to_have_count(10)
        expect(data.locator("tbody tr").first).to_contain_text("9.517%")
        if width <= 390:
            data.focus()
            page.keyboard.press("ArrowRight")
            page.wait_for_function("document.querySelector('#statement-bridges [role=region]').scrollLeft>0")
        mode.select_option("known")
        known.fill("2026-12-25")
        expect(save).to_be_disabled()
        expect(panel.locator("a, table")).to_have_count(0)
        known.fill("2026-12-26")
        for key, size, late, day, count in [
                ("ellomay", 10, "2026-04-30", "2026-05-01", 6),
                ("nokia", 2, "2025-03-12", "2025-03-13", 8),
                ("currency", 12, "2026-04-30", "2026-05-01", 8)]:
            choice.select_option(key)
            through.fill(late)
            expect(save).to_be_disabled()
            expect(panel.locator("a, table")).to_have_count(0)
            through.fill(day)
            expect(data.locator("tbody tr")).to_have_count(size)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            links = panel.locator("a").evaluate_all("""a=>a.map(x=>[
                x.href,x.target,x.rel])""")
            assert len(links) == count and all(href.startswith("https://www.sec.gov/Archives/edgar/data/")
                                               and target == "_blank" and rel == "noopener noreferrer"
                                               for href, target, rel in links)
            display = data.locator("tbody tr").evaluate_all(
                "rows=>rows.map(row=>Array.from(row.cells,x=>x.innerText))")
            with page.expect_download() as download:
                save.click()
            assert download.value.suggested_filename == f"statement-{key}-{day}.csv"
            with download.value.path().open(encoding="utf-8-sig", newline="") as fh:
                rows = list(csv.DictReader(fh))
            assert len(rows) == size
            for row, shown in zip(rows, display, strict=True):
                assert row["Public through"] == row["Later Filed"] == day
                assert row["Review"] == key and row["Recorded through"] == "2026-12-26"
                assert row["CIK"] == ("0000924613" if key == "nokia" else "0000946394")
                assert {href for href, _, _ in links} == {v for v in row.values() if v.startswith("https://")}
                assert checked_amounts(key, row) == shown, (key, row["Line"], shown)
        through.evaluate("e => e.value='2026-12-25'")
        save.click()
        expect(save).to_be_disabled()
        expect(panel.locator("a, table")).to_have_count(0)
        assert len(downloads) == 3 and not outside and not errors, (downloads, outside, errors)
        print(width, "Three comparisons, 24 reconciliations and three downloads passed", flush=True)
    finally:
        page.close()


def main():
    case = ResearchTests()
    case.setUp()
    try:
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        folder = case.path / "site"
        folder.mkdir()
        build_report(case.db, folder / "index.html", "2026-12-25", external_data=True)
        with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(folder))) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                with sync_playwright() as pw:
                    browser = pw.chromium.launch(executable_path=shutil.which("chromium") or pw.chromium.executable_path)
                    for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
                        check(browser, f"http://127.0.0.1:{server.server_port}/", width)
                    browser.close()
            finally:
                server.shutdown()
                thread.join()
    finally:
        case.tearDown()


if __name__ == "__main__":
    main()
