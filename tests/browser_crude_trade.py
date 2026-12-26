"""Local US crude imports workspace, seven widths, external requests blocked."""
import csv
import json
import math
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check(page, width):
    page.set_viewport_size({"width": width, "height": 960})
    panel = page.locator("#published-crude-imports")
    time = panel.get_by_label("Crude known through ET")
    issue = panel.get_by_label("Crude issue")
    measure = panel.get_by_label("Crude chart measure")
    period = panel.get_by_label("Crude period")
    role = panel.get_by_label("Crude geography")
    query = panel.get_by_label("Find a crude supplier or area")
    export = panel.get_by_role("button", name="Export crude CSV")
    latest = panel.get_by_role("button", name="Latest crude imports")
    grid = panel.get_by_role("region", name="Crude import ledger")
    totals = panel.get_by_role("region", name="US crude import coverage")
    graph = panel.get_by_role("group", name="Partners to United States")
    latest.click()
    assert time.input_value() == time.get_attribute("max")
    assert issue.input_value() == "2026-12-08T08:30-05:00" and period.input_value() == "2026-10"
    expect(grid.locator("tbody tr")).to_have_count(31)
    expect(totals.locator("tbody tr")).to_have_count(3)
    expect(panel.locator('input[type="file"]')).to_have_count(0)
    expect(graph.locator("svg path")).to_have_count(6)
    expect(graph.locator("button").first).to_contain_text("116,419 thousand barrels")
    assert graph.evaluate("""g=>{
      const svg=g.querySelector("svg");
      const buttons=Array.from(g.querySelectorAll("button"));
      return svg.getBoundingClientRect().width>0 && buttons.every((button,i)=>{
        const box=button.getBoundingClientRect(),path=svg.querySelectorAll("path")[i];
        const a=path.getPointAtLength(0),b=path.getPointAtLength(path.getTotalLength());
        return box.height>0 && button.scrollWidth<=button.clientWidth+2 &&
          Math.abs(box.top+box.height/2-svg.getBoundingClientRect().top-a.y)<1 &&
          a.x<b.x && svg.querySelectorAll("polygon")[i].points[1].x>b.x;
      });
    }""")
    if width <= 390:
        grid.focus()
        page.keyboard.press("ArrowRight")
        page.wait_for_function("document.querySelector('#published-crude-imports [aria-label=\"Crude import ledger\"]').scrollLeft>0")

    def download(count):
        with page.expect_download() as event:
            export.click()
        with event.value.path().open(encoding="utf-8-sig", newline="") as stream:
            rows = list(csv.DictReader(stream))
        assert len(rows) == count and "private-check" not in str(rows)
        data = panel.evaluate("""p=>{
          const rows=r=>Array.from(p.querySelector('[aria-label="'+r+'"] table').tBodies[0].rows,
            tr=>Array.from(tr.cells,td=>td.innerText));
          const link=p.querySelector("a");
          return {coverage:rows("US crude import coverage"),ledger:rows("Crude import ledger"),
            url:link.href,rel:link.rel,target:link.target,
            published:p.querySelector('[aria-label="Crude issue"]').value,
            through:p.querySelector('[aria-label="Crude known through ET"]').value,
            selected:p.querySelector('[aria-label="Crude chart measure"]').selectedOptions[0].textContent,
            fits:p.scrollWidth<=p.clientWidth+2 && document.documentElement.scrollWidth<=innerWidth+2};
        }""")
        assert data["fits"] and data["target"] == "_blank" and data["rel"] == "noopener noreferrer"
        assert urlsplit(data["url"]).hostname == "www.bea.gov"
        for row, shown in zip(rows, data["ledger"], strict=True):
            assert row["Published"] == data["published"] and row["Published"][:10] < row["Report before"]
            assert row["Known through ET"] == data["through"] and row["Chart measure"] == data["selected"]
            assert row["Source"] == data["url"] and row["US flow"] == "Imports"
            assert row["Row"] in shown[0] and row["Role"] in shown[0]
            assert row["Area"] in shown[0]
            assert row["From"] == (row["Row"] if row["Role"] == "Country" else "")
            assert row["To"] == ("United States" if row["From"] else "")
            for i, (title, unit, world, named, total, coverage) in enumerate(data["coverage"]):
                def m(item):
                    return row[title + " · " + item]

                assert unit == m("Unit")
                assert world.replace(",", "") == m("US total")
                assert named == m("Quantified countries") + " of " + m("Named countries")
                assert total.replace(",", "") == m("Named sum")
                assert coverage == f"{float(m('Named coverage percent')):.3f}%"
                value, share = shown[1+2*i:3+2*i]
                assert value.replace(",", "") == (m("Value") or m("Mark"))
                if m("Value"):
                    weight = 100 * int(m("Value")) / int(m("US total"))
                    assert math.isclose(float(m("Weight percent")), weight, rel_tol=1e-12)
                    assert share == ("<0.001%" if 0 < weight < .001 else f"{weight:.3f}%")
                else:
                    assert value == "(-)" and share == "—" and not m("Weight percent")
        return rows

    original = download(31)
    assert original[2]["Quantity · Value"] == "116419" and original[2]["Quantity · US total"] == "180254"
    assert original[2]["Source"].endswith("/trad1026.pdf#page=37")
    graph.get_by_role("button").nth(1).focus()
    page.keyboard.press("Enter")
    expect(graph.get_by_role("button").nth(1)).to_have_attribute("aria-pressed", "true")
    panel.get_by_role("button", name="Next links").click()
    expect(panel).to_contain_text("Positive links 7–12")
    grid.get_by_role("button", name="Canada", exact=True).click()
    expect(panel).to_contain_text("116,419 / 180,254 = 64.586%")
    measure.select_option("customs")
    query.fill("Canada")
    expect(panel).to_contain_text("9,396,646 / 15,546,211 = 60.443%")
    assert download(1)[0]["Customs value · Named sum"] == "14628145"
    measure.select_option("cif")
    expect(panel).to_contain_text("9,806,010 / 16,177,193 = 60.616%")
    query.fill("Iraq")
    expect(panel).to_contain_text("No positive published weights")
    assert not panel.locator("svg").count()
    period.select_option("2026-09")
    expect(graph).to_contain_text("34,196 USD thousands")
    query.fill("")
    period.select_option("2026 YTD 10")
    role.select_option("Residual")
    expect(panel).to_contain_text("Only named suppliers have country links")
    residuals = download(5)
    assert len({r["Area"] for r in residuals}) == 5 and all(not r["To"] for r in residuals)
    assert residuals[3]["CIF value · Value"] == "42" and residuals[3]["CIF value · US total"] == "142333884"
    role.select_option("Area")
    expect(grid.locator("tbody tr")).to_have_count(5)
    assert not panel.locator("svg").count()
    query.fill("imaginary supplier")
    expect(export).to_be_disabled()
    time.fill("2026-12-08T08:29")
    assert period.input_value() == "2026-09" and "trad1026" not in panel.inner_html()
    time.fill("2026-03-12T08:29")
    assert not panel.locator("table,option,svg,a").count()
    expect(export).to_be_disabled()
    time.fill("2026-03-12T08:30")
    assert period.locator("option").count() == 2 and issue.locator("option").count() == 1
    period.select_option("2025-12")
    role.select_option("Country")
    december = download(20)
    assert december[0]["Quantity · US total"] == "198285" and december[0]["Start"] == "2025-12-01"
    assert december[0]["Source"].endswith("/trad0126.pdf#page=37")
    time.fill("2026-03-08T02:05")
    expect(panel).to_contain_text("daylight saving gap")
    assert not panel.locator("table,option,svg,a").count()
    latest.click()
    time.evaluate("el=>el.value='2026-12-08T08:29'")
    export.click()
    assert not panel.locator("table,option,svg,a").count()
    expect(export).to_be_disabled()
    print(width, "crude imports and 4 CSV comparisons passed", flush=True)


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
        panel = page.locator("#published-crude-imports")
        panel.locator(":scope > summary").focus()
        page.keyboard.press("Enter")
        expect(panel.get_by_role("status")).to_contain_text("31 source rows", timeout=30000)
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
            assert len(downloads) == i * 4
        expect(trade).to_contain_text("CAN → USA")
        expect(panel).not_to_contain_text("private-check")
        assert not errors and not outside, (errors, len(outside))
        browser.close()


if __name__ == "__main__":
    main()
