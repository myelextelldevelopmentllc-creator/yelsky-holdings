"""Exercise the dated US trade tables, published cells and downloads without an import."""
import csv
import json
import shutil
import sys
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check(browser, origin, width, captures):
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
    page.set_default_timeout(12000)
    page.goto(origin+"#desk")
    page.get_by_role("button", name="MACRO · Economy", exact=True).click()
    panel = page.locator("#country-edges")
    panel.get_by_text("Trade dependencies", exact=False).click()
    box = panel.locator("#census-motors")
    box.locator("summary").click()
    expect(box.locator("input[type=file]")).to_have_count(0)
    date = box.get_by_label("Public through", exact=True)
    month = box.get_by_label("Report month", exact=True)
    flow = box.get_by_label("US flow", exact=True)
    period = box.get_by_label("Period", exact=True)
    partner = box.get_by_label("Partner", exact=True)
    export = box.get_by_text("Export flows", exact=True)
    status = box.locator("[role=status]")
    lines = box.locator("table").first.locator("tbody tr")
    same_period = box.locator("table").last.locator("tbody tr")

    def download():
        with page.expect_download() as result:
            export.click()
        with result.value.path().open(encoding="utf-8-sig", newline="") as file:
            return list(csv.DictReader(file))

    if date.input_value() >= "2026-12-08":
        expect(month).to_have_value("2026-10")
        expect(status).to_contain_text("World 35,257")
        expect(lines.first).to_contain_text("13,678")
        assert download()[0]["Published"] == "2026-12-08T08:30-05:00"
        date.fill("2026-12-07")
    expect(month).to_have_value("2026-09")
    expect(month.locator("option")).to_have_count(9)
    expect(lines).to_have_count(14)
    expect(lines.first).to_contain_text("MEX → USA")
    expect(lines.first).to_contain_text("14,125")
    expect(status).to_contain_text("World 32,474")
    expect(box.locator("a").first).to_have_attribute(
        "href", "https://www.bea.gov/sites/default/files/2026-11/trad0926.pdf#page=36")
    if captures:
        box.locator("summary").evaluate("node => node.scrollIntoView({block:'start'})")
        page.screenshot(path=str(captures / f"census-partners-{width}.png"))
    period.select_option("1")
    expect(same_period).to_have_count(2)
    for row in same_period.all():
        expect(row).to_contain_text("14,124")
    period.select_option("2")
    expect(status).to_contain_text("World 304,925")
    partner.fill("Mexico")
    rows = download()
    assert len(rows) == 1
    r = rows[0]
    assert (r["Origin"], r["Destination"], r["Partner value"]) == ("MEX", "USA", "123856")
    assert (r["Start"], r["End"]) == ("2026-01-01", "2026-09-30")
    assert abs(float(r["Partner weight (%)"]) - 100*123856/304925) < 1e-10
    assert r["Published"] == "2026-11-04T08:30-05:00"
    assert r["Source"].endswith("/trad0926.pdf#page=36")
    partner.fill("")
    flow.select_option("exports")
    expect(lines).to_have_count(22)
    box.get_by_label("Order", exact=True).select_option("name")
    expect(lines.first).to_contain_text("USA → AUS")
    box.get_by_label("Product", exact=True).select_option("3")
    partner.fill("RUS")
    expect(lines).to_have_count(1)
    expect(lines.first).to_contain_text("no weight")
    r, = download()
    assert r["Printed mark"] == "(-)" and r["Partner value"] == r["Partner weight (%)"] == ""
    partner.fill("absent")
    expect(export).to_be_disabled()
    expect(box.locator("table")).to_have_count(0)
    partner.fill("")
    date.fill("2026-11-03")
    expect(month).to_have_value("2026-08")
    expect(box.locator('a[href*="trad0926"]')).to_have_count(0)
    date.fill("2026-03-12")
    expect(month).to_have_value("2026-01")
    expect(period).to_have_value("0")
    expect(period.locator('option[value="2"]')).to_have_js_property("disabled", True)
    period.select_option("1")
    expect(status).to_contain_text("2025-12-01")
    date.fill("2026-03-11")
    expect(box.locator("a,table")).to_have_count(0)
    expect(export).to_be_disabled()
    date.fill("")
    expect(status).to_contain_text("Choose a public date")
    expect(export).to_be_disabled()
    date.fill("2026-11-04")
    expect(export).to_be_enabled()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+2")
    assert not errors, errors
    page.close()
    print(width, "Exhibit 18 import, export, original links, cutoffs and rounded cells passed", flush=True)


def reject_damaged_report(instance, origin):
    # Model a corrupt payload that still balances and keeps every country.
    def swap(route):
        result = route.fetch()
        html = result.text()
        start = html.index("const report=") + len("const report=")
        data, length = json.JSONDecoder().raw_decode(html[start:])
        rows = data["motor_trade"]["editions"][-1]["imports"]
        rows["MEX"], rows["CAN"] = rows["CAN"], rows["MEX"]
        body = json.dumps(data).replace("</", "<\\/")
        route.fulfill(response=result, body=html[:start] + body + html[start+length:])

    page = instance.new_page(viewport={"width": 1440, "height": 960}, service_workers="block")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
    page.route(origin, swap)
    page.goto(origin+"#desk")
    page.get_by_role("button", name="MACRO · Economy", exact=True).click()
    panel = page.locator("#country-edges")
    panel.get_by_text("Trade dependencies", exact=False).click()
    expect(panel.get_by_text("Motor trade withheld.", exact=False)).to_be_visible()
    expect(panel.locator("#census-motors")).to_have_count(0)
    expect(panel.get_by_text("Export flows", exact=True)).to_have_count(0)
    expect(panel.get_by_text("View published trade totals", exact=True)).to_be_visible()
    page.unroute(origin, swap)
    page.reload()
    page.get_by_role("button", name="MACRO · Economy", exact=True).click()
    panel.get_by_text("Trade dependencies", exact=False).click()
    expect(panel.locator("#census-motors")).to_be_visible()
    assert not errors, errors
    page.close()
    print("Damaged edition withheld, independent totals available and clean reload passed", flush=True)


if __name__ == "__main__":
    base = sys.argv[1].rstrip("/") + "/"
    if urlsplit(base).hostname != "127.0.0.1":
        raise SystemExit("Use the local Graphite test report.")
    folder = Path(sys.argv[2]) if len(sys.argv) > 2 else None
    if folder:
        folder.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        instance = pw.chromium.launch(executable_path=shutil.which("chromium"))
        for size in (1440, 320, 390, 1280, 1920, 2560, 3440):
            check(instance, base, size, folder)
        reject_damaged_report(instance, base)
        instance.close()
