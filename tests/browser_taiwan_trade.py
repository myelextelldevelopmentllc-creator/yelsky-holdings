"""Run on a local issuer report with the verified Taiwan and US packets."""
import csv
import json
import math
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check(page, width):
    page.set_viewport_size({"width": width, "height": 960})
    panel = page.locator("#taiwan-trade")
    time = panel.get_by_label("Taiwan known through ET")
    issue = panel.get_by_label("Taiwan publication")
    flow = panel.get_by_label("Taiwan direction")
    product = panel.get_by_label("Taiwan product")
    period = panel.get_by_label("Taiwan period")
    query = panel.get_by_label("Taiwan partner or group")
    download = panel.get_by_role("button", name="Export Taiwan CSV")
    latest = panel.get_by_role("button", name="Latest Taiwan trade")
    grid = panel.get_by_role("region", name="Taiwan partner ledger")
    graph = panel.get_by_role("group")
    latest.click()
    assert issue.input_value() == "2026-12-09T16:00+08:00"
    assert time.input_value() == time.get_attribute("max")
    assert period.input_value() == "2026-11" and product.input_value() == "All goods"
    expect(panel.locator('input[type="file"]')).to_have_count(0)
    expect(panel).to_contain_text("Country HHI range 1,307–4,381")
    expect(grid.locator("tbody tr")).to_have_count(7)

    def chart(name, count):
        expect(graph).to_have_attribute("aria-label", name)
        expect(graph.locator("svg path")).to_have_count(count)
        expect(graph.locator("polygon")).to_have_count(count)
        assert graph.evaluate("""g=>{
          const box=g.querySelector("svg").getBoundingClientRect();
          return box.width>0 && box.height>0 && Array.from(g.querySelectorAll("button")).every((button,i)=>{
            const b=button.getBoundingClientRect(),path=g.querySelectorAll("path")[i];
            const a=path.getPointAtLength(0),z=path.getPointAtLength(path.getTotalLength());
            const y=g.getAttribute("aria-label").startsWith("Taiwan")?z.y:a.y;
            return a.x<z.x && g.querySelectorAll("polygon")[i].points[1].x>z.x &&
              button.scrollWidth<=button.clientWidth+2 && Math.abs(box.top+y-b.top-b.height/2)<1;
          });
        }""")

    def capture(count):
        with page.expect_download() as event:
            download.click()
        with event.value.path().open(encoding="utf-8-sig", newline="") as stream:
            rows = list(csv.DictReader(stream))
        assert len(rows) == count and "private-check" not in str(rows)
        info = panel.evaluate("""p=>({
            shown:Array.from(p.querySelector("tbody").rows,tr=>({
              cells:Array.from(tr.cells,c=>c.innerText),url:tr.querySelector("a").href})),
            urls:Array.from(p.querySelectorAll("a"),a=>a.href),
            safe:Array.from(p.querySelectorAll("a")).every(a=>a.rel==='noopener noreferrer' && a.target==='_blank'),
            published:p.querySelector('[aria-label="Taiwan publication"]').value,
            through:p.querySelector('[aria-label="Taiwan known through ET"]').value,
            product:p.querySelector('[aria-label="Taiwan product"]').value,
            body:p.innerText, fits:p.scrollWidth<=p.clientWidth+2 && document.documentElement.scrollWidth<=innerWidth+2
          })""")
        assert info["fits"] and info["safe"]
        assert "https://data.gov.tw/license" in info["urls"]
        assert all(urlsplit(url).hostname in {"www.mof.gov.tw", "service.mof.gov.tw", "www.census.gov", "data.gov.tw"}
                   for url in info["urls"])
        for row, item in zip(rows, info["shown"], strict=True):
            assert row["Reporter"] == "Taiwan" and row["Product"] == info["product"]
            assert row["Known through ET"] == info["through"] and row["Published"] == info["published"]
            assert row["Published"][:10] < row["Report before"]
            assert row["License"] == "OGDL-Taiwan-1.0" and row["Notice"] in info["body"]
            assert row["Value source"] == item["url"] and row["Total source"] in info["urls"]
            assert row["Publication source"] in info["urls"]
            cells = item["cells"]
            assert row["Geography"] in cells[0] and row["Role"] in cells[0]
            assert row["Chinese label"] in cells[0]
            assert cells[1].replace(",", "") == (row["Value"] or row["Mark"])
            if row["Value"]:
                weight = 100 * int(row["Value"]) / int(row["Taiwan total"])
                assert math.isclose(float(row["Weight percent"]), weight, rel_tol=1e-12)
                assert cells[2] == ("<0.001%" if 0 < weight < .001 else f"{weight:.3f}%")
            else:
                assert cells[2] == "—" and not row["Weight percent"]
            if row["Published share percent"]:
                assert cells[3] == f"{float(row['Published share percent']):.1f}%"
            if row["US mirror source"]:
                assert row["US mirror source"] in info["urls"]
                assert row["US mirror published"] == "2026-12-08T08:30-05:00"
            for key in ["Country HHI lower bound", "Country HHI upper bound"]:
                assert f"{int(row[key]):,}" in info["body"]
        return rows

    chart("Taiwan to partners", 3)
    if width <= 390:
        grid.focus()
        page.keyboard.press("ArrowRight")
        page.wait_for_function("document.querySelector('#taiwan-trade [role=region]').scrollLeft>0")
    summary = capture(7)
    assert summary[1]["Value"] == "33007" and summary[1]["Published share percent"] == "35.6"
    assert summary[2]["Role"] == "Group" and not summary[2]["From"]
    query.fill("ASEAN")
    assert not panel.locator("svg").count()
    time.fill("2026-12-08T08:29")
    assert issue.input_value() == "2026-11-09T16:00+08:00"
    assert "11511" not in panel.inner_html() and "census.gov" not in panel.inner_html()
    assert all(not r["US mirror source"] for r in capture(7))
    time.fill("2026-12-08T08:30")
    query.fill("U.S.A.")
    expect(panel).to_contain_text("Exporter less importer -170.9 USD millions")
    assert capture(1)[0]["US mirror USD millions"] == "33103.9"
    flow.select_option("imports")
    period.select_option("2026 YTD 10")
    chart("Partners to Taiwan", 1)
    expect(panel).to_contain_text("Exporter less importer +674.3 USD millions")
    assert capture(1)[0]["Value"] == "49746"
    time.fill("2026-11-09T02:59")
    assert issue.input_value() == "2026-04-16" and issue.locator("option").count() == 1
    assert "11510" not in panel.inner_html() and "census.gov" not in panel.inner_html()
    time.fill("2026-04-16T23:59")
    assert not panel.locator("a,table,option,svg").count()
    expect(download).to_be_disabled()
    time.fill("2026-04-17T00:00")
    assert product.locator("option").count() == 54
    product.select_option("Electronic integrated circuits")
    chart("Taiwan to partners", 6)
    expect(panel).to_contain_text("Country HHI range 1,609–1,610")
    graph.get_by_role("button").nth(1).focus()
    page.keyboard.press("Enter")
    expect(graph.get_by_role("button").nth(1)).to_have_attribute("aria-pressed", "true")
    chips = capture(42)
    assert chips[2]["Geography"] == "Hong Kong" and chips[2]["Value"] == "6715842"
    assert chips[-1]["Printed other"] == "131253" and chips[-1]["Quantified"] == "35"
    product.select_option("Dynamic random access memory integrated circuits")
    flow.select_option("imports")
    expect(download).to_be_disabled()
    expect(panel).to_contain_text("absent from this direction")
    assert not panel.locator("a,table,svg").count()
    product.select_option("Aircraft and parts of headings 8801–8802")
    chart("Partners to Taiwan", 6)
    aircraft = capture(42)
    assert aircraft[23]["Geography"] == "India" and aircraft[23]["Value"] == "876"
    assert aircraft[24]["Geography"] == "United Kingdom" and aircraft[24]["Value"] == "5522"
    assert aircraft[36]["Geography"] == "Belgium" and aircraft[36]["Value"] == "899"
    assert aircraft[37]["Geography"] == "Papua New Guinea" and aircraft[37]["Mark"] == "－"
    query.fill("巴布亞新幾內亞")
    expect(panel).to_contain_text("Zero or unavailable")
    assert not panel.locator("svg").count()
    query.fill("No geography")
    expect(download).to_be_disabled()
    assert not panel.locator("table,svg").count()
    latest.click()
    time.evaluate("t=>t.value='2026-12-09T02:59'")
    download.click()
    assert not panel.locator("a,table,option,svg").count()
    expect(download).to_be_disabled()
    print(width, "Taiwan partner and 6 CSV comparisons passed", flush=True)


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
        panel = page.locator("#taiwan-trade")
        panel.locator(":scope > summary").focus()
        page.keyboard.press("Enter")
        expect(panel.get_by_role("status")).to_contain_text("7 reported rows", timeout=30000)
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
            assert len(downloads) == i * 6
        expect(trade).to_contain_text("CAN → USA")
        expect(panel).not_to_contain_text("private-check")
        assert not errors and not outside, (errors, len(outside))
        browser.close()


if __name__ == "__main__":
    main()
