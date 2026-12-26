"""Check the SEC cover evidence, date boundaries, export and issuer isolation."""
from argparse import ArgumentParser
import csv
from pathlib import Path
from shutil import which
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def exercise(browser, site, width, capture):
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    errors, denied = [], []
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    def intercept(route):
        if route.request.url.startswith(site):
            return route.continue_()
        denied.append(urlsplit(route.request.url).hostname)
        route.abort()

    page.route("**/*", intercept)
    page.goto(site+"#identity")
    page.wait_for_function("window.yelskyReportReady === true", timeout=90000)
    desk = page.locator("#identifier-desk")
    desk.locator(":scope>summary").click()
    field = desk.get_by_label("SEC ticker or CIK")
    area = desk.locator("#ads-annual-evidence")
    rows = area.locator("tbody tr")
    through = area.get_by_label("Annual ADS filings through")

    def search(key):
        field.fill(key)
        expect(area).to_have_count(0)
        field.press("Enter")

    def check(issuer, cik, count, n, acc, date):
        expect(area).to_contain_text(issuer)
        expect(area).to_contain_text(cik)
        expect(rows).to_have_count(2)
        cells = rows.first.locator("td")
        assert cells.all_text_contents()[:3] == [date, f"{count:,}", str(n)]
        assert cells.nth(1).evaluate("el=>getComputedStyle(el).textAlign") == "right"
        assert cells.nth(2).evaluate("el=>getComputedStyle(el).textAlign") == "right"
        url = f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{acc.replace('-', '')}/{acc}-index.htm"
        expect(cells.nth(5).locator("a")).to_have_attribute("href", url)
        assert area.locator("a").evaluate_all(
            "a=>a.every(x=>x.target==='_blank'&&x.rel==='noopener noreferrer'&&x.hostname==='www.sec.gov')")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
        with page.expect_download() as event:
            area.get_by_role("button", name="Export 20-F evidence").click()
        with open(event.value.path(), encoding="utf-8-sig", newline="") as handle:
            saved = list(csv.DictReader(handle))
        assert len(saved) == 2 and len(saved[0]) == 16
        assert saved[0]["ordinary_shares_outstanding"] == str(count)
        assert saved[0]["ordinary_shares_per_ads"] == str(n)
        assert saved[0]["ordinary_as_of"] == date and saved[0]["sec_index"] == url
        assert saved[0]["accepted_et"].startswith(saved[0]["filed"]+" ")
        assert all(x["registrant_cik"] == cik and x["form"] == "20-F" for x in saved)
        assert all(x["known_through"] == through.input_value() for x in saved)
        assert "figi" not in saved[0] and "ads_outstanding" not in saved[0]

    search("arm@nasdaq")
    check("Arm Holdings plc", "0001973239", 1064055252, 1, "0001973239-26-000097", "2026-03-31")
    if capture:
        capture.mkdir(parents=True, exist_ok=True)
        area.screenshot(path=capture/f"arm-units-{width}.png")
    through.fill("2026-05-25")
    expect(rows).to_have_count(1)
    expect(area).not_to_contain_text("0001973239-26-000097")
    expect(rows).to_contain_text("1,056,513,738")
    through.fill("2025-05-27")
    expect(rows).to_have_count(0)
    expect(area.locator("a,button")).to_have_count(0)
    through.fill("2026-05-26")
    expect(rows).to_have_count(2)
    search("ARM@NYSE")
    expect(area).to_have_count(0)
    search("CIK: 1574232")
    check("Addex Therapeutics Ltd", "0001574232", 147831814, 120, "0001104659-26-062447", "2025-12-31")
    expect(area).not_to_contain_text("Arm Holdings")
    through.fill("2026-05-14")
    expect(rows).to_have_count(1)
    expect(rows).to_contain_text("128,292,969")
    search("MSFT")
    expect(area).to_have_count(0)
    expect(desk).to_contain_text("1 listing match")
    expect(page.locator("#bulk-match textarea")).to_have_value("")
    search("ARM")
    expect(area).to_be_visible()
    page.goto(site+"#terminal")
    expect(field).to_have_value("")
    expect(area).to_have_count(0)
    assert not errors and not denied, (errors, denied)
    print(width, "two 20-F issuers, four filings, two 16-field CSV exports, dates and clearing passed", flush=True)
    page.close()


if __name__ == "__main__":
    parser = ArgumentParser()
    parser.add_argument("url")
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args()
    if urlsplit(args.url).hostname != "127.0.0.1":
        raise SystemExit("Use an isolated local report")
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=which("chromium") or pw.chromium.executable_path)
        for width in (1440, 320, 390, 1280, 1920, 2560, 3440):
            exercise(b, args.url.rstrip("/")+"/", width, args.screenshots)
        b.close()
