"""Review a loopback Dec 25 archive or a synthetic Dec 27 eligibility fixture."""
import csv
from decimal import Decimal
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from shutil import which
import sys
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def printed(row):
    if not row["Printed figure"]:
        return "Absent in this source"
    qualifier = "" if row["Qualifier"] == "Reported" else row["Qualifier"] + " "
    return qualifier + row["Printed figure"] + " " + row["Original unit"]


def number(value):
    return f"{Decimal(value):,f}" if value else "—"


def check(page, panel, box, width, later):
    page.set_viewport_size({"width": width, "height": 970})
    day = box.get_by_label("Issuance evidence through")
    topic = box.get_by_label("Issuance view")
    edition = box.get_by_label("Issuance edition")
    period = box.get_by_label("Issuance observation")
    field = box.get_by_label("Issuance measure")
    save = box.get_by_role("button", name="Export issuance")
    reset = box.get_by_role("button", name="Restore issuance defaults")
    details = box.get_by_role("region", name="Issuance details")
    history = box.get_by_role("region", name="Issuance history")
    active = details.locator("tbody tr[aria-current=true]")
    report_day = "2026-12-27" if later else "2026-12-25"

    def fits():
        assert box.evaluate("""box=>document.documentElement.scrollWidth<=innerWidth+1 &&
          box.scrollWidth<=box.clientWidth+1 && [...box.querySelectorAll('input,select,button,a')]
          .filter(x=>x.getClientRects().length && !x.closest('.tablewrap')).every(x=>{
            const b=x.getBoundingClientRect();
            return b.left>=-1 && b.right<=innerWidth+1 && (x.tagName!=='BUTTON'||x.scrollWidth<=x.clientWidth+1)
          })"""), width

    def dated_only():
        assert not box.locator("a[href*='_ISS.pdf'],a[href*='2027_CJ']").count()
        assert all(s not in box.inner_html() for s in ("521.2", "558.7", "26_ISS.pdf", "post-close", "2027_CJ",
                                                       "FY 2027", "610355", "44,265.032741", "Table 3"))
        assert not {"Monthly tables", "Fiscal quarters", "Calendar years"} & set(topic.locator("option").all_text_contents())

    def capture():
        with page.expect_download() as download:
            save.click()
        with download.value.path().open(encoding="utf-8-sig", newline="") as stream:
            rows = list(csv.DictReader(stream))
        assert rows and "Private comparison" not in str(rows)
        data = box.evaluate("""root=>({
          text:root.innerText, links:[...root.querySelectorAll('a')].map(a=>a.href),
          detail:[...root.querySelectorAll('[aria-label="Issuance details"] tbody tr')].map(tr=>
            Array.from(tr.cells,c=>c.textContent)),
          history:[...root.querySelectorAll('[aria-label="Issuance history"] tbody tr')].map(tr=>[
            ...Array.from(tr.cells,c=>c.textContent),
            tr.querySelector('[aria-hidden=true] span')?.style.width,
            tr.querySelector('button').getAttribute("aria-current")]),
        })""")
        selected = [r for r in rows if r["Selected"] == "Yes"]
        assert selected and len(selected) == len(data["detail"])
        through, key = day.input_value(), field.input_value()
        assert all(r["Report date"] == report_day and r["Evidence through"] == through and
                   r["Eligible from"] <= through <= report_day and r["Series"] == key for r in rows)
        assert all(r["Original"].startswith("https://www.") for r in rows)
        for r, cells in zip(selected, data["detail"], strict=True):
            assert r["Original"] in data["links"]
            for name in ("Publication evidence", "Other URL", "Other publication evidence"):
                assert not r[name] or r[name] in data["links"]
            for name in ("Source", "Review", "Scope", "Source day", "First observed", "Clock as printed", "Eligible from"):
                assert r[name] in " ".join(data["text"].split()), (name, r[name])
            prefix = r["Qualifier"] + " " if r["Qualifier"] in ("More than", "Approximately", "Partial period") else ""
            assert cells[:6] == [r["Measure"], printed(r), prefix + number(r["Reference USD m"]), r["Type"],
                                 r["Check"] or "—", number(r["Difference USD m"])]
            if r["Other URL"]:
                assert r["Other source"] in data["text"] and r["Other eligible from"] <= through
                assert "eligible from " + r["Other eligible from"] in data["text"]
                assert r["Other time zone"] == ("Unspecified" if r["Other clock"] else "")
                assert cells[6:] == [r["Other figure"] + " " + r["Other unit"], number(r["Other USD m"]),
                                     number(r["Table less other USD m"])]
        points = [r for r in rows if r["Measure"] == key]
        assert len(points) == len(data["history"]) or (len(points) == 1 and not data["history"])
        if data["history"]:
            for r, (label, displayed, original, eligible, pct, current) in zip(points, data["history"], strict=True):
                assert label == r["Observation"] and eligible == r["Eligible from"]
                assert displayed == (number(r["Reference USD m"]) if r["Qualifier"] == "Reported" else "—")
                assert original == printed(r)
                assert (current == "true") == (r["Selected"] == "Yes")
                if r["Chart USD m"]:
                    m = float(r["Chart maximum USD m"])
                    value = float(r["Chart USD m"])
                    assert 0 <= value <= m
                    assert abs(float(pct.rstrip("%")) - (100 * value / m if m else 0)) < .001
                else:
                    assert not pct
        expect(active.locator("td").first).to_have_text(key)
        fits()
        return rows

    def jump(label):
        button = history.get_by_role("button", name="Review " + label, exact=True)
        button.focus()
        page.keyboard.press("Enter")
        expect(box.locator("h4").first).to_be_focused()

    reset.click()
    expect(day).to_have_value(report_day)
    expect(topic).to_have_value("Monthly notices")
    expect(period).to_have_value("2026-11")
    expect(field).to_have_value("Total issuance")
    if width <= 390:
        details.focus()
        page.keyboard.press("ArrowRight")
        page.wait_for_function("""document.querySelector('#agency-issuance [aria-label="Issuance details"]').scrollLeft>0""")
    monthly = capture()
    assert len(monthly) == 42 and monthly[0]["Difference USD m"] == "-10"
    assert monthly[4]["Printed figure"] == "20.40" and monthly[5]["Qualifier"] == "More than"
    jump("2026-08")
    expect(active).to_contain_text("52.14 USD bn")

    if later:
        box.get_by_role("button", name="Review 2026-09 · Table 1").click()
        expect(period).to_have_value("2026-08")
        expect(edition).to_have_value("table-2026-09")
        september = capture()
        assert len(september) == 450 and september[0]["Period"] == "2026-09"
        assert september[-1]["Period"] == "2024-09"
        assert all(not r["Source day"] and r["First observed"] == "2026-12-26" for r in september)
        for r in (r for r in september if r["Other URL"]):
            assert r["Selected"] == "Yes" and r["Period"] == "2026-08"
        assert sorted(int(r["Table less other USD m"]) for r in september if r["Other URL"]) == [-279, -275, -274, 5]
        edition.select_option("table-2026-10")
        expect(period).to_have_value("2026-08")
        expect(active).to_contain_text("51,866")
        expect(box).to_contain_text("disagree")
        box.get_by_role("button", name="Review Dated announcements").click()
        expect(period).to_have_value("2026-08")
        expect(active).to_contain_text("52.14 USD bn")
        box.get_by_role("button", name="Review 2026-10 · Table 1").click()
        jump("2026-10")
        october = capture()
        assert len(october) == 450 and october[0]["Period"] == "2026-10"
        assert october[-1]["Period"] == "2024-10"
        assert october[8]["Reference USD m"] == "2954" and october[8]["Difference USD m"] == "-1"
        assert october[17]["Reference USD m"] == "44265"
        fields = ("Period", "Measure", "Reference USD m", "Difference USD m")
        assert [[a[f] for f in fields] for a in october[18:]] == [[b[f] for f in fields] for b in september[:-18]]
        field.select_option("I · Multifamily RX")
        zeros = capture()
        assert all(r["Chart USD m"] == r["Chart maximum USD m"] == "0" for r in zeros if r["Measure"] == r["Series"])
        expect(box).to_contain_text("All reported values are zero")
        topic.select_option("Fiscal disclosures")
        period.select_option("audit-2025")
        box.get_by_role("button", name="Review FY 2025 adjustment").click()
        adjustment = capture()
        assert [r["Reference USD m"] for r in adjustment] == ["526400", "521200", "558700"]
        assert adjustment[0]["Difference USD m"] == "5200" and not adjustment[0]["Source day"]
        expect(history).to_have_count(0)
        box.get_by_role("button", name="Review Annual reports").click()
        expect(period).to_have_value("audit-2025")
        expect(active).to_contain_text("526.4 USD bn")
        box.get_by_role("button", name="Review 2026-09 · Table 3").click()
        expect(period).to_have_value("2025")
        filed = capture()
        assert len(filed) == 35
        assert filed[5]["Printed figure"] == "521204335866"
        assert filed[5]["Other figure"] == "526.4"
        assert filed[5]["Table less other USD m"] == "-5195.664134"
        assert filed[5]["Other day"] == "2025-12-18" and filed[5]["Other eligible from"] == "2025-12-19"
        assert all(r["Difference USD m"] == "0" for r in filed if r["Measure"] == "Total issuance")
        edition.select_option("quarters-2026-10")
        period.select_option("2026")
        current = capture()
        assert current[5]["Table less other USD m"] == "-2744.908719"
        assert current[5]["Reference USD m"] == "610355.091281"
        jump("FY 2027 · partial Q1")
        field.select_option("Fiscal Q1")
        partial = capture()
        assert not partial[0]["Printed figure"] and partial[1]["Printed figure"] == "44265032741"
        assert partial[1]["Qualifier"] == "Partial period" and not partial[1]["Chart USD m"]
        assert all(not r["Chart USD m"] for r in partial[:5])
        expect(box).to_contain_text("table title ends in FY 2026")
        topic.select_option("Calendar years")
        for code, amount, difference in [("2026-10", "498.21", "-1"), ("2026-09", "453.94", "4")]:
            edition.select_option("calendar-" + code)
            annual = capture()
            assert len(annual) == 47 and annual[0]["Printed figure"] == amount
            assert annual[0]["Difference USD m"] == difference and annual[0]["Qualifier"] == "Partial period"
            assert not annual[0]["Chart USD m"] and annual[-1]["Period"] == "CY 1980"
            assert annual[1]["Reference USD m"] == "539980"
            assert annual[1]["Difference USD m"] == "4"
        box.get_by_role("button", name="Review 2026-09 · Table 1").click()
        expect(period).to_have_value("2026-09")
        day.fill("2026-12-26")
        dated_only()
        topic.select_option("Fiscal disclosures")
        period.select_option("audit-2026")
        expect(box).not_to_contain_text("post-close")
        day.fill("2026-12-27")
        topic.select_option("Monthly tables")
        day.fill("2026-12-26")
        dated_only()
        expect(box).to_contain_text("Previous edition unavailable")
        return 10

    dated_only()
    expect(topic.locator("option")).to_have_count(2)
    field.select_option("MBS outstanding")
    period.select_option("2023-07")
    bounds = capture()
    assert bounds[5]["Reference USD m"] == "3070000" and not bounds[5]["Chart USD m"]
    expect(active).to_contain_text("2.440 USD tn")
    period.select_option("2023-11")
    field.select_option("Ginnie Mae I total")
    expect(active).to_contain_text("More than 810 USD m")
    day.fill("2023-08-07")
    early = capture()
    assert len(early) == 24 and all(r["Source day"] == "2023-08-07" for r in early)
    assert [r["Reference USD m"] for r in early if r["Measure"] == "Ginnie Mae I total"] == ["900", "", "", ""]
    assert "301-trillion" not in box.inner_html() + str(early)
    for invalid in ("2023-08-06", "", "2026-12-26"):
        day.fill(invalid)
        expect(save).to_be_disabled()
        assert not box.locator("a,table,option").count()
    reset.click()
    topic.select_option("Fiscal disclosures")
    expect(period).to_have_value("annual-2026")
    annual = capture()
    assert len(annual) == 8 and annual[0]["Clock as printed"] == "10:00 AM"
    day.fill("2026-11-13")
    expect(period).to_have_value("audit-2025")
    assert "613.1" not in box.inner_text()
    day.fill("2026-11-14")
    period.select_option("audit-2026")
    prior = capture()
    assert len(prior) == 6 and prior[0]["Reference USD m"] == "613100"
    assert prior[0]["Source day"] == "2026-11-13" and not prior[0]["Clock as printed"]
    assert "annual-financial-report-global" not in str(prior) + box.inner_html()
    reset.click()
    if width in (390, 1440):
        local = panel.get_by_text("Optional private aggregates", exact=True)
        local.click()
        row = dict(start="2024-11-01", end="2024-11-30", known="2024-12-04", published="2024-12-03",
                   definition="Test", source="Synthetic", id="A", universe="Private comparison", version="a",
                   citation="Example", kind="structured", product="CMBS", issuerClass="Non-agency", vintage="2020",
                   rating=None, term="15Y", couponPct=4, price=98.25, priceBasis="% par", volume=80,
                   volumeUnit="USD m", volumeStatus="Capped", frequency="Monthly")
        panel.get_by_label("Local aggregates").set_input_files({
            "name": "test.json", "mimeType": "application/json", "buffer": json.dumps([row]).encode()})
        expect(panel).to_contain_text("Private comparison")
        expect(box).not_to_contain_text("Private comparison")
        assert capture() == monthly
        expect(panel).to_contain_text("Private comparison")
        panel.get_by_role("button", name="Clear activity", exact=True).click()
        local.click()
        expect(panel).not_to_contain_text("Private comparison")
        return 6
    return 5


def review(origin, widths, later):
    if urlsplit(origin).hostname != "127.0.0.1" or not origin.startswith("http://127.0.0.1:"):
        raise SystemExit("Use an HTTP loopback report at 127.0.0.1")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which("chromium") or pw.chromium.executable_path)
        page = browser.new_page(viewport={"width": widths[0], "height": 970},
                                service_workers="block", timezone_id="Asia/Tokyo")
        errors, downloads, outside = [], [], []
        page.set_default_timeout(50000)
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
        box = panel.locator("#agency-issuance")
        expect(box.locator("select,table")).to_have_count(0)
        expect(panel.get_by_label("Local aggregates")).to_be_hidden()
        outside.clear()
        box.locator("summary").focus()
        page.keyboard.press("Enter")
        for width in widths:
            start = len(downloads)
            count = check(page, panel, box, width, later)
            assert not outside and not errors, (outside, errors)
            assert len(downloads) - start == count
            print(width, count, "issuance exports", "Dec 27 fixture" if later else "Dec 25 archive", flush=True)
        browser.close()


def fixture(widths):
    # Only the local report date advances. The public receipts are the same
    # data as the archive and every network request stays on loopback.
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from research.report import build_report
    from test_research import ResearchTests

    class Quiet(SimpleHTTPRequestHandler):
        def log_message(self, *_args):
            pass

    case = ResearchTests()
    case.setUp()
    try:
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = case.path / "site"
        root.mkdir()
        build_report(case.db, root / "index.html", "2026-12-27", external_data=True)
        with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(root))) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                review(f"http://127.0.0.1:{server.server_port}/", widths, True)
            finally:
                server.shutdown()
                thread.join()
    finally:
        case.tearDown()


if __name__ == "__main__":
    sizes = list(map(int, sys.argv[2:])) or [320, 390, 1280, 1440, 1920, 2560, 3440]
    if sys.argv[1] == "--eligibility":
        fixture(sizes)
    else:
        review(sys.argv[1].rstrip("/") + "/", sizes, False)
