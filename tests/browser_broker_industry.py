"""Use only a loopback issuer report prepared for 25 December 2026."""
import csv
from decimal import Decimal
import json
from shutil import which
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def review_width(page, panel, box, width):
    page.set_viewport_size({"width": width, "height": 970})
    day = box.get_by_label("Broker evidence through")
    topic = box.get_by_label("Industry view")
    sample = box.get_by_label("Broker sample")
    measure = box.get_by_label("Broker chart")
    region = box.get_by_role("region")
    chart = box.get_by_role("group")
    bars = chart.get_by_role("button")
    selected = region.locator("tbody tr[aria-current=true]")
    restore = box.get_by_role("button", name="Restore broker defaults")
    export = box.get_by_role("button", name="Export broker industry")

    def fits():
        assert box.evaluate("""box=>document.documentElement.scrollWidth<=innerWidth+1 &&
          box.scrollWidth<=box.clientWidth+1 && [...box.querySelectorAll('input,select,button,a')]
          .filter(x=>x.getClientRects().length).every(x=>{
            const rect=x.getBoundingClientRect();
            return rect.left>=-1 && rect.right<=innerWidth+1 &&
              (x.tagName!=='BUTTON' || x.scrollWidth<=x.clientWidth+1);
          })"""), width

    def capture():
        with page.expect_download() as download:
            export.click()
        with download.value.path().open(encoding="utf-8-sig", newline="") as stream:
            rows = list(csv.DictReader(stream))
        data = box.evaluate("""box=>({
          text:box.innerText, links:[...box.querySelectorAll('a')].map(a=>a.href),
          heads:[...box.querySelectorAll('th')].map(t=>t.textContent),
          cells:[...box.querySelectorAll('tbody tr')].map(tr=>[...tr.cells].map(c=>c.textContent)),
          bars:[...box.querySelectorAll('[role=group] button')].map(b=>[
            b.children[0].textContent,parseFloat(b.children[1].firstElementChild.style.width),
            b.children[2].textContent])
        })""")
        assert rows and "Private fixture" not in str(rows)
        assert len(rows) == len(data["cells"])
        assert len(data["bars"]) == sum(r["Chart value"] != "" for r in rows)
        kind, cohort = topic.input_value(), sample.input_value()
        through, metric = day.input_value(), measure.input_value()
        for i, (row, fields) in enumerate(zip(rows, data["cells"], strict=True)):
            assert row["Topic"] == kind and row["Sample"] == cohort
            assert row["Report date"] == "2026-12-25" and row["Evidence through"] == through
            assert row["Published"] <= row["Evidence through"] <= row["Report date"]
            assert row["Chart measure"] == metric
            assert row["Original"] in data["links"] and row["Publication record"] in data["links"]
            assert not row["Definition record"] or row["Definition record"] in data["links"]
            for key in ("Source", "Document dated", "Published", "Reference", "Definition",
                        "Coverage", "Method", "Reconciliation"):
                assert row[key] in " ".join(data["text"].split()), (key, row[key])
            for key, text in zip(data["heads"], fields, strict=True):
                if key == data["heads"][0]:
                    assert text == row[key]
                else:
                    assert Decimal(text.replace(",", "").rstrip("%")) == Decimal(row[key])
            if row["Chart value"]:
                key = row["Chart measure"]
                name, pct, value = data["bars"][i]
                assert name == fields[0] and value == fields[data["heads"].index(key)]
                assert row["Chart value"] == row[key]
                assert abs(pct - 100 * float(row[key]) / float(row["Chart maximum"])) < .001
        fits()
        return rows

    restore.click()
    expect(day).to_have_value("2026-12-25")
    expect(sample).to_have_value("All registered · 2018-12")
    expect(measure).to_have_value("Dual share %")
    expect(box).to_contain_text("359 dual firms")
    expect(bars).to_have_count(7)
    bars.first.focus()
    page.keyboard.press("Enter")
    expect(selected).to_be_focused()
    expect(selected).to_contain_text("Over $50bn")
    bars.nth(6).click()
    expect(selected).to_contain_text("Under $1m")
    if width <= 390:
        region.focus()
        page.keyboard.press("ArrowRight")
        page.wait_for_function("document.querySelector('#broker-industry .tablewrap').scrollLeft>0")
    final = capture()
    assert final[-1]["Firms"] == "3764" and final[-1]["Dual firms"] == "563"
    assert final[-1]["Dual share %"] == "14.96" and not final[-1]["Chart value"]
    assert final[-1]["Published"] == "2019-07-12"
    extra = "Additional SEC-only dual count, all sizes"
    assert final[-1][extra] == "359" and not any(r[extra] for r in final[:-1])
    sample.select_option("Retail activity · 2018-12")
    measure.select_option("Customer accounts")
    retail = capture()
    assert retail[-1]["Customer accounts"] == "138724784" and retail[-1]["Dual firms"] == "452"
    expect(box).not_to_contain_text("359 dual firms")
    assert not any(r[extra] for r in retail)
    day.fill("2019-07-11")
    assert "86031" not in box.inner_html()
    expect(topic.locator("option")).to_have_count(1)
    expect(sample.locator("option")).to_have_count(2)
    expect(box).to_contain_text("Unresolved firm count")
    expect(box).to_contain_text("Previous sample unavailable")
    measure.select_option("Firms")
    old = capture()
    assert old[-1]["Firms"] == "3841" and sum(int(r["Firms"]) for r in old[:-1]) == 3846
    assert all("3,846" in r["Reconciliation"] and "3,841" in r["Reconciliation"] for r in old)
    assert "86031" not in str(old)
    day.fill("2018-05-09")
    sample.select_option("Retail activity · 2017-12")
    assert capture()[-1]["Dual firms"] == "360"
    for invalid in ("2018-05-08", "", "2026-12-26"):
        day.fill(invalid)
        expect(export).to_be_disabled()
        assert not box.locator("a,table,option,[role=group]").count()
        assert "83062" not in box.inner_html()
    day.fill("2019-07-12")
    expect(sample.locator("option")).to_have_count(4)
    assert "86031" in box.inner_html()
    day.fill("2025-06-25")
    assert "2506.pdf" not in box.inner_html()
    day.fill("2025-06-26")
    topic.select_option("Industry structure")
    expect(sample).to_have_value("Clearing and carrying")
    expect(bars).to_have_count(15)
    expect(region.locator("tbody tr")).to_have_count(15)
    measure.select_option("Carrying asset share %")
    clearing = capture()
    assert clearing[8]["All firms"] == "3794" and clearing[8]["Asset difference USD bn"] == "-0.1"
    assert clearing[-1]["All firms"] == "3341" and clearing[-1]["Carrying firms"] == "158"
    assert all(r["Chart maximum"] == "100" and r["Document dated"] == "2025-06" for r in clearing)
    sample.select_option("Asset concentration")
    measure.select_option("Top 5% asset share %")
    concentration = capture()
    assert concentration[-1]["Top 5% firms"] == "168" and concentration[-1]["Top 1% asset share %"] == "79.1"
    assert all("overlap" in r["Reconciliation"] for r in concentration)
    day.fill("2026-06-16")
    expect(topic.locator("option")).to_have_count(2)
    assert "105655" not in box.inner_html()
    day.fill("2026-06-17")
    topic.select_option("Recent SEC estimates")
    expect(chart).to_have_count(0)
    expect(measure).to_be_hidden()
    registered = capture()
    assert len(registered) == 1 and registered[0]["Firms"] == "3277"
    assert not registered[0]["Chart measure"] and not registered[0]["Chart maximum"]
    sample.select_option("Order origins · 2026-01")
    orders = capture()
    assert [r["Firms"] for r in orders] == ["806", "595"]
    assert all("overlap" in r["Reconciliation"] and r["Coverage period"] == "2026-01" for r in orders)
    day.fill("2026-06-16")
    assert "105655" not in box.inner_html() and "2026-01" not in box.inner_text()
    restore.click()
    expect(sample).to_have_value("All registered · 2018-12")
    expect(day).to_have_value("2026-12-25")
    if width in (390, 1440):
        private = panel.get_by_text("Optional private aggregates", exact=True)
        private.click()
        record = dict(start="2024-11-01", end="2024-11-30", known="2024-12-04", published="2024-12-03",
                      definition="Test", source="Synthetic", id="A", universe="Private fixture", version="a",
                      citation="Table 1", kind="registrations", firms=None, coverage="Partial", registration="Example")
        panel.get_by_label("Local aggregates").set_input_files({
            "name": "test.json", "mimeType": "application/json", "buffer": json.dumps([record]).encode()})
        expect(panel).to_contain_text("Private fixture")
        expect(box).not_to_contain_text("Private fixture")
        assert capture() == final
        expect(panel).to_contain_text("Private fixture")
        panel.get_by_role("button", name="Clear activity", exact=True).click()
        private.click()
        expect(panel).not_to_contain_text("Private fixture")
        expect(region.locator("tbody tr")).to_have_count(8)


def run():
    origin = sys.argv[1].rstrip("/") + "/"
    if urlsplit(origin).hostname != "127.0.0.1" or not origin.startswith("http://127.0.0.1:"):
        raise SystemExit("Use an HTTP loopback report at 127.0.0.1")
    widths = list(map(int, sys.argv[2:])) or [320, 390, 1280, 1440, 1920, 2560, 3440]
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which("chromium") or pw.chromium.executable_path)
        page = browser.new_page(viewport={"width": widths[0], "height": 970}, service_workers="block")
        page.set_default_timeout(45000)
        errors, outside, downloads = [], [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("download", lambda item: downloads.append(item.suggested_filename))

        def local(route):
            if route.request.url.startswith(origin):
                return route.continue_()
            outside.append(route.request.url)
            route.abort()

        page.route("**/*", local)
        page.goto(origin + "#desk", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady===true")
        panel = page.locator("#market-activity")
        panel.locator(":scope > summary").click()
        box = panel.locator("#broker-industry")
        expect(box.locator("select,table")).to_have_count(0)
        expect(panel.get_by_label("Local aggregates")).to_be_hidden()
        outside.clear()
        box.locator("summary").focus()
        page.keyboard.press("Enter")
        for width in widths:
            start = len(downloads)
            review_width(page, panel, box, width)
            assert not errors and not outside, (errors, outside)
            assert len(downloads) - start == (9 if width in (390, 1440) else 8)
            print(width, len(downloads) - start, "broker exports, chart and publication checks passed", flush=True)
        browser.close()


if __name__ == "__main__":
    run()
