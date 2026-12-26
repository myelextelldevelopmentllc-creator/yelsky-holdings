"""Join an archived directory to the SEC action register, without changing keys."""
from argparse import ArgumentParser
import json
from pathlib import Path
import shutil
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

parser = ArgumentParser(description=__doc__)
parser.add_argument("url")
parser.add_argument("--archive", type=Path)
parser.add_argument("--screenshots", type=Path)
args = parser.parse_args()
url = args.url.rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Local reports only")
if args.archive:
    assert json.loads((args.archive/"refresh.json").read_text())["as_of"] == "2026-12-25"
if args.screenshots:
    args.screenshots.mkdir(exist_ok=True, parents=True)


def download(page, button):
    with page.expect_download() as result:
        button.click()
    return json.loads(result.value.path().read_bytes())


def examine(page, width):
    page.goto(url+"#identity", wait_until="domcontentloaded")
    comparison = page.locator("#listing-comparison")
    comparison.locator("summary").first.click(timeout=90000)
    view = page.locator("#directory-disclosures")
    export = comparison.get_by_role("button", name="Export comparison JSON")
    if not args.archive:
        expect(comparison).to_contain_text("No comparable earlier edition")
        expect(view).to_have_count(0)
        expect(export).to_be_disabled()
        return
    expect(comparison).to_contain_text("1–20 of 28 matches", timeout=30000)
    search = comparison.get_by_label("Search both dates")
    search.fill("AATD")
    row = comparison.locator("tbody tr")
    expect(row).to_have_count(1)
    expect(row.locator("td").first).to_have_text("BOLD")
    expect(comparison).to_contain_text("Directory tickers are shown as published")
    expect(view).to_contain_text("14 linked SEC observations")
    trigger = view.locator("button")
    trigger.focus()
    trigger.press("Enter")
    expect(trigger).to_have_attribute("aria-expanded", "true")
    expect(view).to_contain_text("disclosed AATD")
    expect(view).to_contain_text("Trading confirmed")
    expect(view).to_contain_text("2026-12-22 17:17:24 ET")
    root = "https://www.sec.gov/Archives/edgar/data/1782303/000119312526507016/"
    expect(view.locator('a[href$="d103009d8k.htm"]').first).to_have_attribute("href", root+"d103009d8k.htm")
    data = download(page, export)
    assert len(data["rows"]) == 1 and data["rows"][0]["ticker"] == "BOLD"
    facts = data["issuer_disclosures"]
    assert len(facts) == 14 and all(r["cik"] == "0001782303" and r["published"] < "2026-12-25" for r in facts)
    assert all([s["ticker"] for s in r["directory_observations"]] == ["BOLD", "BOLD"] for r in facts)
    assert any(r["symbol"] == "AATD" and r["published"] == "2026-12-22" for r in facts)
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    if args.screenshots and width in (390, 1440):
        comparison.scroll_into_view_if_needed()
        page.screenshot(path=args.screenshots/f"issuer-directory-{width}.png")
    search.fill("RPID")
    expect(view).to_contain_text("7 linked SEC observations")
    expect(trigger).to_have_attribute("aria-expanded", "false")
    trigger.click()
    expect(view).not_to_contain_text("AATD")
    expect(view).to_contain_text("filed unverified")
    expect(view).to_contain_text("Exchange notice signed")
    expect(row).to_contain_text("Only earlier")
    removal = download(page, export)
    assert len(removal["issuer_disclosures"]) == 7
    cert, = (r for r in removal["issuer_disclosures"] if r["form"] == "15-12G")
    assert cert["kind"] == "Registration" and cert["filed"] is None and cert["accepted"] is None
    assert cert["symbol"] == "" and cert["published"] == "2026-12-21"
    expect(view).to_contain_text("Form 15 certification signed")
    ex, = (r for r in removal["issuer_disclosures"] if r["form"] == "25-NSE")
    assert ex["filed"] is None and ex["accepted"] is None
    assert ex["cik"] == "0001380106" and ex["filer_cik"] == "0001354457"
    assert ex["directory_observations"] == [{"side":"earlier", "ticker":"RPID", "venue":"NASDAQ"}]
    search.fill("MSFT")
    expect(view).to_have_count(0)
    expect(export).to_be_disabled()
    comparison.get_by_label("Review", exact=True).select_option("All keys")
    result = download(page, export)
    assert len(result["rows"]) == 1 and result["issuer_disclosures"] == []
    comparison.get_by_role("button", name="Use local directory").click()
    expect(view).to_have_count(0)
    expect(export).to_be_disabled()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    print(width, "symbol and issuer filings, exchange notice, three scoped exports and clear", flush=True)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 390, 320, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width":width, "height":1024}, service_workers="block")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
        examine(page, width)
        assert not errors, errors
        page.close()
    browser.close()
