"""Keyboard and privacy checks for published reference lookups. Loopback only."""
from argparse import ArgumentParser
from pathlib import Path
import json
import shutil
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect


def exercise(browser, site, width, archived, captures, public):
    context = browser.new_context(viewport={"width":width,"height":960}, service_workers="block")
    page = context.new_page()
    requests, errors = [], []
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    def dispatch(route):
        url = route.request.url
        if url == site+"world-indicators.json" and not archived:
            meta = {"page":1,"pages":1,"total":4,"sourceid":"2","lastupdated":"2026-01-02"}
            return route.fulfill(json=[[meta,[{"countryiso3code":code,"country":{"value":name},
                "indicator":{"id":key},"date":"2024","value":i} for i,(code,name) in enumerate(
                 [("JPN","Japan"),("USA","United States"),("CAN","Canada"),("WLD","World")])]]
                for key in ["TX.VAL.MRCH.CD.WT","TM.VAL.MRCH.CD.WT"]])
        if url.startswith(site):
            return route.continue_()
        requests.append(urlsplit(url).hostname)
        if url.endswith("/series"):
            assert "authorization" not in route.request.headers
            return route.fulfill(json=public or {"checked":"2026-11-15T08:00:00Z","series":{"t10y":[["2026-11-13",3.4]]}},
                                 headers={"Access-Control-Allow-Origin":"*"})
        route.abort()

    page.route("**/*", dispatch)
    page.goto(site, wait_until="domcontentloaded")
    expect(page.locator("html:not([data-preparing])")).to_have_count(1, timeout=90000)
    active = page.locator("#shell-company")
    dialog = page.locator("#terminal-command")
    field = page.locator("#terminal-command-query")
    choices = page.locator("#terminal-command-results [role=option]")

    def search(q, text):
        if not dialog.is_visible():
            page.keyboard.press("Control+k")
        field.fill(q)
        expect(field).to_be_focused()
        expect(page.locator("#terminal-command-results")).to_contain_text(text)

    def choose(q, text):
        search(q, text)
        if choices.count() > 1:
            field.press("Enter")
            expect(dialog).to_be_visible()
            field.press("ArrowDown")
        field.press("Enter")
        expect(dialog).to_be_hidden()

    choose("MSFT DES","MSFT")
    expect(active).to_contain_text("MSFT")
    before = len(requests)
    search("PORT a","Natural Earth")
    expect(page.locator("#shell-command-help")).to_contain_text("AIRPORT JFK")
    expect(choices).to_have_count(40)
    field.press("Alt+PageDown")
    expect(page.locator("#shell-command-status")).to_contain_text("41–80")
    field.press("Alt+PageUp")
    expect(page.locator("#shell-command-status")).to_contain_text("1–40")
    search("airport JFK","John F Kennedy")
    search("FX XXX/USD","No published")
    search("WDI JPN","Japan")
    assert len(requests) == before
    choose("PORT Rotterdam","Rotterdam")
    origin=page.locator("#port-distance select").nth(1)
    expect(origin).to_be_focused()
    expect(origin.locator("option:checked")).to_contain_text("Rotterdam")
    choose("AIRPORT JFK","John F Kennedy")
    expect(origin.locator("option:checked")).to_contain_text("JFK")
    expect(active).to_contain_text("MSFT")
    choose("FX EUR/USD","EUR/USD")
    expect(page.locator("#official-fx-base")).to_have_value("EUR")
    expect(page.locator("#official-fx-quote")).to_have_value("USD")
    expect(page.locator("#official-fx-base")).to_be_focused()
    day=page.locator("#official-fx-cutoff")
    day.fill("2000-01-01")
    search("FX EUR/USD","No published")
    field.press("Escape")
    expect(day).to_have_value("2000-01-01")
    choose("SERIES DGS10","Treasury")
    metric=page.locator("#official-series [data-metric=t10y]")
    expect(metric).to_be_focused(timeout=15000)
    if public:
        period,value = public["series"]["t10y"][-1]
        expect(metric.locator("strong").first).to_have_text(str(value))
        expect(metric.locator(".metric-period").first).to_contain_text(period)
    group=page.locator('#official-series select[aria-label="Indicator group"]')
    group.select_option(label="Jobs and wages")
    expect(metric).to_be_hidden()
    fetches=len(requests)
    choose("SERIES DGS10","Treasury")
    expect(metric).to_be_visible()
    expect(metric).to_be_focused()
    assert len(requests)==fetches
    choose("WDI JPN","Japan")
    country=page.locator("#economy-country-a")
    expect(country).to_have_value("JPN",timeout=30000)
    expect(country).to_be_focused()
    choose("WDI canada","Canada")
    expect(country).to_have_value("CAN")
    if archived:
        assert country.locator("option").count() >= 190
        search("WDI Aruba","Aruba")
        field.press("Escape")
    page.locator("#economy-rights").evaluate("el=>el.checked=true")
    search("WDI Japan","private comparison")
    expect(choices).to_have_count(0)
    field.press("Escape")
    expect(country).to_have_value("CAN")
    expect(active).to_contain_text("MSFT")
    if captures:
        captures.mkdir(exist_ok=True, parents=True)
        search("SERIES Treasury","Treasury")
        dialog.screenshot(path=captures/f"directory-{width}.png")
    assert not errors,errors
    print(width,"two location types, pagination, currency cutoff, series, country, selected issuer and isolation passed",
          flush=True)
    context.close()


if __name__ == "__main__":
    parser=ArgumentParser()
    parser.add_argument("url")
    parser.add_argument("--archive",action="store_true")
    parser.add_argument("--screenshots",type=Path)
    parser.add_argument("--published-series",type=Path)
    args=parser.parse_args()
    if urlsplit(args.url).hostname!="127.0.0.1":
        raise SystemExit("Requires a local report")
    public=None
    if args.archive:
        if not args.published_series:
            parser.error("Archive mode requires the public series snapshot")
        public=json.loads(args.published_series.read_bytes())
        assert set(public)=={"checked","series"} and isinstance(public["series"],dict)
        assert len(public["series"]["t10y"])>0
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which("chromium") or pw.chromium.executable_path)
        for width in (1440,320,390,1280,1920,2560,3440):
            exercise(browser,args.url.rstrip("/")+"/",width,args.archive,args.screenshots,public)
        browser.close()
