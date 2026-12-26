"""Inspect published company and exchange evidence in the local Identity route."""
import argparse
import csv
import io
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

WIDTHS = (1440, 320, 390, 1280, 1920, 2560, 3440)


def verify(browser, url, width, captures):
    page = browser.new_page(viewport={"width": width, "height": 950}, service_workers="block")
    errors, offsite = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def isolate(route):
        address = route.request.url
        if address.startswith(url):
            return route.continue_()
        if "sec.gov" in address:
            offsite.append(address)
        route.abort()

    page.route("**/*", isolate)
    page.goto(url+"#identity", wait_until="domcontentloaded")
    panel = page.locator("#nyse-symbol-events")
    summary = panel.locator("summary")
    summary.focus(timeout=90000)
    summary.press("Enter")
    rows = panel.locator("tbody tr")
    detail = panel.locator('[aria-live="polite"]')
    query = panel.get_by_label("Symbol or issuer CIK")
    kind = panel.get_by_label("Event type")
    filed = panel.get_by_label("Filed before")
    through = panel.get_by_label("Events through")
    knowledge = panel.get_by_label("Limit by catalogue date")
    known = panel.get_by_label("Recorded through")
    export = panel.get_by_role("button", name="Export events CSV")

    def save(count):
        expect(rows).to_have_count(count)
        with page.expect_download() as download:
            export.click()
        raw = download.value.path().read_bytes().decode("utf-8-sig")
        records = list(csv.DictReader(io.StringIO(raw)))
        assert len(records) == count and all(None not in row for row in records)
        return records

    def empty():
        expect(rows).to_have_count(0)
        expect(panel.locator("a")).to_have_count(0)
        expect(export).to_be_disabled()

    expect(panel).to_contain_text("4 legal parties")
    expect(panel).to_contain_text("3 issuer CIKs")
    data = save(12)
    assert len({row["Accession"] for row in data}) == 10
    assert [e["Event day"] for e in data] == sorted(e["Event day"] for e in data)
    query.fill("aa")
    spin = save(2)
    assert [row["Issuer CIK"] for row in spin] == ["0000004281", "0001675149"]
    assert spin[0]["Received"] == "" and spin[0]["Scheduled day"] == "2016-11-01"
    assert (spin[1]["Received"], spin[1]["Per shares held"]) == ("1", "3")
    query.fill("4281")
    expect(rows).to_have_count(8)
    panel.get_by_role("button", name="Howmet legal name").click()
    expect(detail).to_contain_text("2020-03-31")
    expect(detail).to_contain_text("filed 2020-04-06")
    kind.select_option("succession")
    expect(rows).to_have_count(1)
    expect(detail).to_contain_text("Pennsylvania corporation ceased")
    expect(detail).to_contain_text("accepted 2018-02-23 17:34:24 ET")
    expect(detail).to_contain_text("filed 2018-02-26")
    filed.fill("2018-02-26")
    empty()
    filed.fill("2018-02-27")
    expect(rows).to_have_count(1)
    through.fill("2017-12-30")
    empty()
    through.fill("2017-12-31")
    expect(rows).to_have_count(1)
    knowledge.check()
    known.fill("2026-12-25")
    empty()
    known.fill("2026-12-26")
    assert save(1)[0]["Recorded through"] == "2026-12-26"
    panel.get_by_role("button", name="Reset events").click()
    expect(known).to_be_hidden()
    query.fill("ARNC")
    expect(rows).to_have_count(6)
    button = panel.get_by_role("button", name="ARNC reassigned")
    button.press("Enter")
    expect(detail).to_contain_text("0001790982")
    expect(detail).to_contain_text("one new common share per four")
    expect(detail.locator("a").first).to_have_attribute(
        "href", "https://www.sec.gov/Archives/edgar/data/1790982/000110465920043138/0001104659-20-043138-index.htm")
    if captures:
        captures.mkdir(exist_ok=True, parents=True)
        summary.evaluate("el => el.scrollIntoView({block:'start'})")
        page.screenshot(path=captures/f"nyse-events-{width}.png")
    expect(panel.locator('[aria-pressed="true"]')).to_have_count(1)
    panel.get_by_role("button", name="Removal notice").click()
    expect(detail).to_contain_text("filer CIK 0000876661")
    expect(detail.locator("a").first).to_have_attribute(
        "href", "https://www.sec.gov/Archives/edgar/data/876661/000087666123000671/0000876661-23-000671-index.htm")
    expect(detail.locator("a")).to_have_count(3)
    expect(detail.locator("a").last).to_have_attribute(
        "href", "https://www.sec.gov/Archives/edgar/data/876661/000087666123000671/ruleprovisionnotice.htm")
    expect(detail).to_contain_text("confirmed suspension")
    for a in detail.locator("a").all():
        assert a.get_attribute("target") == "_blank"
        assert {"noopener", "noreferrer"} <= set(a.get_attribute("rel").split())
    rows_csv = save(6)
    assert [r["Cash per eligible share"] for r in rows_csv[-2:]] == ["30", ""]
    assert [r["Filer CIK"] for r in rows_csv[-2:]] == ["0001790982", "0000876661"]
    assert rows_csv[-1]["Trading suspended"] == "2023-08-18"
    assert rows_csv[-1]["Scheduled day"] == "2023-08-29"
    assert rows_csv[-1]["SEC index"] == detail.locator("a").first.get_attribute("href")
    query.fill("HWM")
    expect(rows).to_have_count(2)
    expect(detail).not_to_contain_text("0000876661")
    query.fill("ZZZZZ")
    empty()
    query.fill("<img>")
    empty()
    expect(panel.locator("img")).to_have_count(0)
    query.fill("AA")
    filed.fill("")
    empty()
    panel.get_by_role("button", name="Reset events").click()
    expect(rows).to_have_count(12)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    assert not errors and not offsite, (errors, offsite)
    page.close()
    print(width, "12 events, 10 filings, 4 CSVs, successor identities, exact date filters and NYSE form passed", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--width", type=int, choices=WIDTHS)
    parser.add_argument("--captures", type=Path)
    args = parser.parse_args()
    url = args.url.rstrip("/") + "/"
    if urlsplit(url).hostname != "127.0.0.1":
        raise SystemExit("A local loopback report is required")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        for width in ([args.width] if args.width else WIDTHS):
            verify(browser, url, width, args.captures)
        browser.close()
