"""Reconcile an unchanged Dec 25 WDI archive with the comparison on a loopback report."""
import csv
from decimal import Decimal
from hashlib import sha256
import json
from pathlib import Path
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

DIGEST = "19bd55b710b1e9d08c997ddaaceb44bd675932e69ac7dc90ca45c0fb73871a83"
EXCLUDE = set(("AFE AFW ARB CEB CHI CSS EAP EAR EAS ECA ECS EMU EUU FCV HIC HPC IBD IBT IDA IDB IDX INX "
               "LAC LCN LDC LIC LMC LMY LTE MEA MIC MNA NAC OED OSS PRE PSS PST SAS SSA SSF SST TEA TEC "
               "TLA TMN TSA TSS UMC WLD").split())
SERIES = {
    "NY.GDP.MKTP.KD.ZG": ("Real GDP growth", "% annual"),
    "FP.CPI.TOTL.ZG": ("Consumer price inflation", "% annual"),
    "SL.UEM.TOTL.ZS": ("Unemployment (modeled ILO estimate)", "% of labor force"),
    "SP.POP.TOTL": ("Population", "persons"),
    "BN.CAB.XOKA.GD.ZS": ("Current account balance", "% of GDP"),
}


def expected(raw):
    assert sha256(raw).hexdigest() == DIGEST, "Use the original December 25, 2026 WDI snapshot"
    source, names = {}, {}
    for meta, records in json.loads(raw):
        assert meta["sourceid"] == "2" and meta["lastupdated"] == "2026-12-16"
        for row in records:
            code, indicator = row["countryiso3code"], row["indicator"]["id"]
            if code in EXCLUDE or indicator not in SERIES:
                continue
            name = row["country"]["value"]
            assert names.setdefault(code, name) == name
            key = (code, indicator, row["date"])
            assert key not in source
            source[key] = row["value"]
    assert len(names) == 216 and len(source) == 10800 and "XKX" in names
    return names, source


def number(cell):
    return None if cell == "" else float(cell)


def reconcile(download, table, names, source):
    assert len(download) == len(table) == 1080
    assert [(r["ISO3"], r["Series"]) for r in download] == [
        (code, indicator) for code in sorted(names) for indicator in SERIES]
    for record, cells in zip(download, table):
        code, indicator = record["ISO3"], record["Series"]
        assert cells[0] == code and cells[6] == record["Economy"] == names[code]
        assert cells[1:3] == [record["Indicator"], record["Unit"]] == list(SERIES[indicator])
        assert cells[7] == record["Comparison"] and cells[10] == indicator
        assert record["Source ID"] == "2" and record["Source"] == "World Bank WDI · current revisions"
        assert record["Indicator URL"] == "https://data.worldbank.org/indicator/" + indicator
        assert record["Scope"] == "All eligible economies"
        assert record["Report date"] == record["Updates through"] == "2026-12-25"
        values = []
        for i, (end, year) in enumerate((("Start", "2024"), ("End", "2025"))):
            assert record[end + " year"] == year
            assert cells[8+i] == record[end + " WDI update"] == "2026-12-16"
            value = source[code, indicator, year]
            assert number(record[end + " value"]) == value
            assert record[end + " status"] == ("Unreported" if value is None else "Reported")
            if value is None:
                assert cells[3+i] == "—"
            else:
                assert abs(float(cells[3+i].replace(",", ""))-value) <= 0.000501
            values.append(value)
        unit = "persons" if indicator == "SP.POP.TOTL" else "pp"
        assert record["Change unit"] == unit
        if None in values:
            assert cells[5] == "—" and record["Change"] == "" and "unreported" in cells[7]
        else:
            delta = float(Decimal(str(values[1])) - Decimal(str(values[0])))
            assert record["Comparison"] == "Comparable" and number(record["Change"]) == delta
            assert cells[5].endswith(" " + unit)
            assert abs(float(cells[5].split()[0].replace(",", ""))-delta) <= 0.000501
    assert sum(r["Comparison"] == "Comparable" for r in download) == 921


def check(browser, origin, width):
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    errors, external, snapshots = [], [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(55000)

    def local(route):
        if route.request.url.startswith(origin):
            return route.continue_()
        external.append(urlsplit(route.request.url).hostname)
        return route.abort()

    def watch(response):
        if response.url == origin + "world-indicators.json":
            snapshots.append(response)

    page.on("response", watch)
    page.route("**/*", local)
    try:
        page.goto(origin + "#desk", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady === true")
        page.get_by_role("button", name="MACRO · Economy", exact=True).click()
        expect(page.locator("#economy-status")).to_contain_text("216 economies", timeout=35000)
        assert len(snapshots) == 1
        names, source = expected(snapshots[0].body())
        external.clear()
        panel = page.locator("#country-fundamentals")
        rows = panel.locator("tbody tr")
        run = panel.get_by_role("button", name="Compare all eligible economies")
        export = panel.get_by_role("button", name="Export cohort CSV")
        codes = panel.get_by_label("Economy codes")
        cutoff = panel.get_by_label("Universe date")
        yr = panel.get_by_label("Comparison year")
        yr.select_option("2025")
        expect(codes).to_have_value("")
        expect(page.locator("#economy-rights")).not_to_be_checked()
        expect(panel.get_by_text("Compare investment conditions")).to_be_hidden()
        run.click()
        expect(rows).to_have_count(1080)
        expect(panel).to_contain_text("216 economies · 921/1080 comparable pairs")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
        assert panel.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
        assert panel.locator("a").evaluate_all("""a=>a.every(l=>l.hostname==='data.worldbank.org'
            && l.target==='_blank' && l.rel==='noopener noreferrer')""")
        expect(panel.locator("a")).to_have_count(5)
        if width <= 390:
            scroll = panel.get_by_role("group", name="Annual WDI changes")
            scroll.focus()
            scroll.press("ArrowRight")
            page.wait_for_function("document.querySelector('#country-fundamentals [role=group]').scrollLeft>0")
            expect(scroll).to_be_focused()
            assert scroll.evaluate("""host=>{
                host.scrollLeft=host.scrollWidth;
                const left=host.getBoundingClientRect().left;
                return host.scrollLeft>100 && ['th','td'].every(tag=>
                  Math.abs(host.querySelector(tag).getBoundingClientRect().left-left)<3)
            }""")

        def save():
            with page.expect_download() as item:
                export.click()
            with item.value.path().open(encoding="utf-8-sig", newline="") as stream:
                data = list(csv.DictReader(stream))
            assert len(data) == rows.count()
            return data

        data = save()
        reconcile(data, rows.evaluate_all("rows=>rows.map(r=>[...r.cells].map(c=>c.textContent))"), names, source)
        series = panel.get_by_label("Cohort indicator")
        coverage = panel.get_by_label("Pair coverage")
        coverage.select_option("gaps")
        expect(rows).to_have_count(159)
        assert save() == [r for r in data if r["Comparison"] != "Comparable"]
        series.select_option("SP.POP.TOTL")
        expect(rows).to_have_count(0)
        expect(export).to_be_disabled()
        coverage.select_option("paired")
        expect(rows).to_have_count(216)
        assert save() == [r for r in data if r["Series"] == "SP.POP.TOTL"]
        cutoff.fill("2026-12-15")
        expect(export).to_have_count(0)
        run.click()
        expect(panel).to_contain_text("No eligible WDI")
        expect(rows).to_have_count(0)
        expect(panel.locator("a")).to_have_count(0)
        cutoff.fill("2026-12-16")
        run.click()
        expect(rows).to_have_count(1080)
        cutoff.fill("2026-12-26")
        run.click()
        expect(panel).to_contain_text("no later than the report")
        expect(rows).to_have_count(0)
        expect(export).to_have_count(0)
        cutoff.fill("2026-12-25")
        custom = panel.get_by_role("button", name="Compare published indicators")
        order = sorted(names, reverse=True)
        full = ", ".join(order).lower()
        assert len(full) > 1000
        codes.fill(full)
        expect(codes).to_have_value(full)
        custom.click()
        expect(rows).to_have_count(1080)
        custom_rows = save()
        assert [r["ISO3"] for r in custom_rows[::5]] == order
        assert all(r["Scope"] == "Custom economy codes" for r in custom_rows)
        for invalid in [full + ", BRA", "USA,WLD", "USA,HIC", "zaf,00A", "ßD", "ıND", "ſLV"]:
            codes.fill(invalid)
            expect(export).to_have_count(0)
            custom.click()
            expect(panel).to_contain_text("unique, supported")
            expect(rows).to_have_count(0)
        codes.fill("bra")
        yr.select_option("2016")
        custom.click()
        expect(rows).to_have_count(5)
        assert all(r["Start status"] == "Absent" and r["Start WDI update"] == "" and r["Change"] == ""
                   for r in save())
        page.locator("#economy-profile-year").select_option("2024")
        expect(yr).to_have_value("2024")
        expect(export).to_have_count(0)
        assert len(snapshots) == 1 and not external and not errors, (external, errors)
        print(width, "Dec 25 · 216 economies · 1,080 rows and exports · cutoffs, gaps and custom list passed", flush=True)
    finally:
        page.close()


def main():
    origin = sys.argv[1].rstrip("/") + "/"
    parts = urlsplit(origin)
    if parts.scheme != "http" or parts.hostname != "127.0.0.1" or parts.username or parts.password:
        raise SystemExit("Use a loopback report with the original December 25 WDI data")
    with sync_playwright() as pw:
        executable = shutil.which("chromium") or pw.chromium.executable_path
        if not Path(executable).exists():
            raise SystemExit("Chromium required")
        browser = pw.chromium.launch(executable_path=executable)
        for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
            check(browser, origin, width)
        browser.close()


if __name__ == "__main__":
    main()
