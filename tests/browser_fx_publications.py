"""Run on a loopback issuer report with the December 21 H.10 weekly release."""
import csv
from datetime import datetime, timedelta
from decimal import Decimal, localcontext
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check(page, panel, width):
    page.set_viewport_size({"width": width, "height": 960})
    source = panel.get_by_label("Official FX observation")
    day = panel.get_by_label("FX release cutoff")
    base = panel.get_by_label("FX base currency")
    quote = panel.get_by_label("FX quote currency")
    status = panel.get_by_role("status")
    history = panel.get_by_role("button", name="Export H.10 history")
    save = panel.get_by_role("button", name="Export H.10 conversion")
    reverse = panel.get_by_role("button", name="Reverse pair", exact=True)
    amount = panel.get_by_label("H.10 original amount")
    known = panel.get_by_label("H.10 known through UTC")
    output = panel.locator("#official-fx-result")

    def capture(button, length):
        with page.expect_download() as event:
            button.click()
        with event.value.path().open(encoding="utf-8-sig", newline="") as f:
            rows = list(csv.DictReader(f))
        assert len(rows) == length
        assert panel.evaluate("""p=>p.scrollWidth<=p.clientWidth+2 &&
            document.documentElement.scrollWidth<=innerWidth+2 &&
            Array.from(p.querySelectorAll('a')).every(a=>a.target==='_blank' && a.rel==='noopener noreferrer')""")
        selected_day = day.input_value()
        for row in rows:
            assert row["Source"] == "Board of Governors of the Federal Reserve System"
            assert row["Observation"] < row["Release"] <= row["Release cutoff"] == selected_day
            assert row["Dated release"] == "https://www.federalreserve.gov/releases/h10/"+row["Release"].replace("-", "")+"/"
            assert row["Revision"] == "H10:"+row["Release"]+":as-issued"
            assert row["Rate basis"] == "New York noon buying rate"
        return rows

    day.fill("2026-12-21")
    expect(source.locator("option")).to_have_count(71)
    source.select_option("H10-2026-12-18")
    base.select_option("EUR")
    quote.select_option("USD")
    expect(status).to_contain_text("Published · 1.0693 USD per EUR")
    expect(output).to_contain_text("observation 2026-12-18 · release 2026-12-21")
    expect(output.get_by_text("Open dated release", exact=False)).to_have_attribute(
        "href", "https://www.federalreserve.gov/releases/h10/20261221/")
    panel.get_by_text("Convert a EUR amount", exact=False).click()
    stamp = known.input_value()
    amount.fill("-12345678901234567890.12345678")
    expect(output).to_contain_text("USD -13201234449090123444.909012334854")
    row = capture(save, 1)[0]
    assert row["Converted amount"] == "USD -13201234449090123444.909012334854"
    assert row["Original amount"] == "EUR "+amount.input_value()
    assert row["Quote per base"] == row["Input or expression"] == "1.0693"
    assert row["Local read UTC"] == row["Known through UTC"]
    previous = datetime.fromisoformat(stamp)-timedelta(milliseconds=1)
    # Chromium normalizes datetime-local values and Playwright compares the
    # normalized string to fill's input, including omitted trailing zeros.
    value = (previous.isoformat(timespec="milliseconds").rstrip("0").rstrip(".")
             if previous.microsecond or previous.second else previous.isoformat(timespec="minutes"))
    known.fill(value)
    assert datetime.fromisoformat(known.input_value()) == previous
    expect(save).to_be_disabled()
    expect(output).to_contain_text("No local receipt")
    expect(output).not_to_contain_text("13201234449090123444")
    known.fill(stamp)
    for bad in ["1e3", "=SUM(A1)", "3,004", "4.5.6", "1"*101]:
        amount.fill(bad)
        expect(save).to_be_disabled()
    amount.fill("0.00000001")
    expect(output).to_contain_text("USD 0.000000010693")
    rows = capture(history, 70)
    assert all("Original amount" not in r for r in rows)
    assert [r["Observation"] for r in rows if r["Quote per base"] == "ND"] == [
        "2026-11-26", "2026-11-11", "2026-10-12"]
    assert all(r["Method"] == "Published" for r in rows if r["Quote per base"] != "ND")
    reverse.click()
    expect(status).to_contain_text("Reciprocal")
    expect(amount).to_have_count(0)
    expect(save).to_have_count(0)
    reverse_row = capture(history, 70)[0]
    assert reverse_row["Method"] == "Reciprocal"
    assert reverse_row["Quote leg"] == "1.0693 USD per EUR"
    assert reverse_row["Precision"] == "Up to 10 significant digits"
    base.select_option("EUR")
    quote.select_option("JPY")
    expect(status).to_contain_text("Derived cross")
    expect(amount).to_have_count(0)
    derived = capture(history, 70)[0]
    assert derived["Input or expression"] == "161.6700 ÷ (1 ÷ 1.0693)"
    assert derived["Base leg"] == "1.0693 USD per EUR"
    assert derived["Quote leg"] == "161.6700 JPY per USD"
    assert Decimal(derived["Quote per base"]) == Decimal("161.6700") * Decimal("1.0693")
    base.select_option("USD")
    panel.get_by_text("Convert a USD amount", exact=False).click()
    amount.fill("0012.000")
    expect(output).to_contain_text("USD 0012.000 × 161.6700 = JPY 1940.04")
    assert capture(save, 1)[0]["Original amount"] == "USD 0012.000"
    amount.evaluate("v=>v.value='3.000'")
    save.click()
    expect(output).to_contain_text("JPY 485.01")
    source.select_option("ECB-2026-12-18")
    expect(amount).to_have_count(0)
    expect(history).to_have_count(0)
    base.select_option("EUR")
    quote.select_option("USD")
    expect(status).to_contain_text("Published · 1.0704 USD per EUR")
    source.select_option("H10-2026-11-26")
    expect(status).to_contain_text("No published rate")
    expect(amount).to_have_count(0)
    source.select_option("H10-2026-12-18")
    day.evaluate("d=>d.value='2026-12-20'")
    history.click()
    expect(source.locator("option")).to_have_count(66)
    expect(source).to_have_value("ECB-2026-12-18")
    assert "/h10/20261221/" not in output.inner_html()
    day.fill("2026-12-14")
    source.select_option("H10-2026-12-11")
    panel.get_by_text("Historical FX studies", exact=False).click()
    period = panel.get_by_label("FX study window")
    period.evaluate("w=>w.value='1'")
    panel.get_by_role("button", name="Export H.10 studies").click()
    expect(panel.get_by_role("button", name="Export H.10 studies")).to_be_disabled()
    day.fill("2026-09-20")
    expect(source).to_be_disabled()
    expect(output.locator("input,a,table")).to_have_count(0)
    print(width, "direct, reciprocal, cross, no-data and five downloads passed", flush=True)


def main():
    origin = sys.argv[1].rstrip("/") + "/"
    if urlsplit(origin).hostname != "127.0.0.1":
        raise SystemExit("Use a loopback report")
    widths = list(map(int, sys.argv[2:])) or [320, 390, 1280, 1440, 1920, 2560, 3440]
    with sync_playwright() as pw, localcontext() as precision:
        precision.prec = 90
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        page = browser.new_page(viewport={"width": widths[0], "height": 960}, service_workers="block")
        errors, downloads, outside = [], [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("download", lambda d: downloads.append(d.suggested_filename))
        page.set_default_timeout(30000)

        def local(route):
            if route.request.url.startswith(origin):
                return route.continue_()
            outside.append(route.request.url)
            route.abort()

        page.route("**/*", local)
        page.goto(origin+"#desk", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady===true")
        page.get_by_role("button", name="MACRO · Economy", exact=True).click()
        panel = page.locator("#official-series #official-fx-reference")
        panel.locator(":scope > summary").focus()
        page.keyboard.press("Enter")
        outside.clear()
        for i, width in enumerate(widths, 1):
            check(page, panel, width)
            assert len(downloads) == i*5
        assert not errors and not outside, (errors, len(outside))
        browser.close()


if __name__ == "__main__":
    main()
