"""Local issuer report with the reviewed services archive. No external traffic."""
import csv
import json
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check(page, width):
    page.set_viewport_size({"width": width, "height": 960})
    panel = page.locator("#service-releases")
    time = panel.get_by_label("Services known through ET")
    kind = panel.get_by_label("Breakdown")
    period = panel.get_by_label("Service period")
    product = panel.get_by_label("Historical service")
    focus = panel.get_by_label("Review row")
    mode = panel.get_by_label("Service view")
    issue = panel.get_by_label("Publication", exact=True)
    export = panel.get_by_role("button", name="Export services CSV")
    latest = panel.get_by_role("button", name="Latest services")
    grid = panel.get_by_role("region", name="US services evidence")
    latest.click()
    expect(panel.locator('input[type="file"]')).to_have_count(0)
    expect(panel).to_contain_text("No import required")
    expect(grid.locator("tbody tr")).to_have_count(27)
    assert period.input_value() == "2026 Q3"
    assert not product.is_visible() and mode.is_disabled()
    assert issue.input_value() == "2026-12-08T08:30-05:00"
    assert time.input_value() == time.get_attribute("max") and time.input_value().endswith("T00:00")
    assert grid.get_attribute("tabindex") == "0"
    if width <= 390:
        grid.focus()
        page.keyboard.press("ArrowRight")
        page.wait_for_function("document.querySelector('#service-releases [role=region]').scrollLeft > 0")

    def capture(count):
        with page.expect_download() as event:
            export.click()
        with event.value.path().open(encoding="utf-8-sig", newline="") as stream:
            rows = list(csv.DictReader(stream))
        assert len(rows) == count and "private-check" not in str(rows)
        body = grid.locator("tbody tr").evaluate_all("""lines=>lines.map(line=>({
          values: Array.from(line.cells,cell=>cell.innerText),
          links: Array.from(line.querySelectorAll("a"),a=>[a.href,a.target,a.rel])
        }))""")
        assert len(body) == count
        selected, cutoff = issue.input_value(), time.input_value()
        for row, shown in zip(rows, body, strict=True):
            assert row["selected_release"] == selected
            assert row["public_through_et"] == cutoff
            assert row["published"][:10] < row["report_before"]
            expected = {row[key] for key in ["exports_source", "imports_source", "earlier_exports_source",
                                              "earlier_imports_source"] if row[key]}
            assert {url for url, _, _ in shown["links"]} == expected
            for url, target, rel in shown["links"]:
                assert urlsplit(url).hostname in {"apps.bea.gov", "www.bea.gov"}
                assert target == "_blank" and rel == "noopener noreferrer"
            for i, field in enumerate(["exports", "imports", "balance"], 2):
                text = row[field] or row[field + "_mark"] or "—"
                assert shown["values"][i].replace(",", "") == text
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 2")
        assert panel.evaluate("p=>p.scrollWidth <= p.clientWidth + 2")
        assert grid.locator("tbody td:nth-child(3)").first.evaluate("e=>getComputedStyle(e).whiteSpace==='nowrap'")
        return rows

    partners = capture(27)
    assert partners[9]["partner"] == "Ireland" and partners[9]["balance"] == "22698"
    assert partners[9]["printed_less_calculated"] == "-1"
    assert partners[24]["partner"] == "CAFTA-DR" and partners[24]["balance_mark"] == "n.a."
    assert partners[24]["balance"] == partners[24]["balance_change"] == ""
    focus.select_option("Ireland")
    period.select_option("2025")
    mode.select_option("revisions")
    assert [r["balance"] for r in capture(4)] == ["68110", "66293", "66293", "66293"]
    issue.select_option("2026-06-09T08:30-04:00")
    assert period.input_value() == "2026 Q1" and not focus.input_value()
    assert "trad1026" not in panel.inner_html()
    time.fill("2026-12-08T08:29")
    assert "trad1026" not in panel.inner_html() and "2026-12-08T08:30" not in panel.inner_html()
    assert period.input_value() == "2026 Q2"
    assert capture(27)[9]["balance"] == "21748"
    time.fill("2026-12-08T08:30")
    kind.select_option("category")
    assert "Ireland" not in panel.text_content()
    national = capture(12)
    assert national[0]["balance"] == "29986" and national[0]["balance_change"] == "-1181"
    assert national[0]["exports_source"].endswith("#page=17")
    assert national[0]["imports_source"].endswith("#page=18")
    focus.select_option("Total services")
    mode.select_option("history")
    history = capture(34)
    assert history[-2]["period"] == "2026-09" and history[-2]["balance_revision"] == "302"
    assert history[-2]["revised_flag"] == "(R)"
    period.select_option("2026 YTD 10")
    assert [r["period"] for r in capture(3)] == [f"{y} YTD 10" for y in (2024, 2025, 2026)]
    time.fill("2026-03-08T02:30")
    expect(panel).to_contain_text("daylight saving gap")
    assert not panel.locator("option, a, table").count()
    time.fill("2019-10-15T23:59")
    expect(export).to_be_disabled()
    assert not panel.locator("option, a, table").count()
    time.fill("2019-10-16T00:00")
    assert kind.input_value() == "detail" and kind.locator("option").count() == 1
    assert "trad1026" not in panel.inner_html() and "Exhibit 20b" not in panel.text_content()
    expect(panel).to_contain_text("Release time unavailable")
    period.select_option("2016")
    annual = capture(73)
    cyprus = next(r for r in annual if r["partner"] == "Cyprus")
    assert cyprus["imports_mark"] == "(D)" and not cyprus["imports"] and not cyprus["balance"]
    product.select_option("Maintenance and repair services n.i.e.")
    assert period.input_value() == "2016"
    small = {r["partner"]: r for r in capture(73)}
    assert small["Bulgaria"]["imports_mark"] == "(*)" and not small["Bulgaria"]["balance"]
    assert small["Cyprus"]["imports"] == "0" and small["Cyprus"]["balance"] == "1"
    focus.select_option("Ireland")
    period.select_option("2018")
    product.select_option("Travel (all purposes)")
    assert capture(1)[0]["balance"] == "-914"
    product.select_option("Charges for the use of intellectual property n.i.e.")
    ip = capture(1)[0]
    assert ip["exports_source"].endswith("#page=60") and ip["balance"] == "12500"
    time.fill("")
    assert export.is_disabled() and not panel.locator("a,table").count()
    latest.click()
    # Revalidate the release before exporting even without a dispatched input.
    time.evaluate("t=>t.value='2026-12-08T08:29'")
    export.click()
    expect(export).to_be_disabled()
    assert not panel.locator("a,table").count()
    print(width, "services and 10 CSV comparisons passed", flush=True)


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
        panel = page.locator("#service-releases")
        panel.locator(":scope > summary").focus()
        page.keyboard.press("Enter")
        expect(panel.get_by_role("status")).to_contain_text("Exhibit 20b", timeout=30000)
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
            assert len(downloads) == i * 10
        expect(trade).to_contain_text("CAN → USA")
        expect(panel).not_to_contain_text("private-check")
        assert not errors and not outside, (errors, len(outside))
        browser.close()


if __name__ == "__main__":
    main()
