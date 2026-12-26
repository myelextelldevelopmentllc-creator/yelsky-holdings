"""Exercise the Graphite power card with local, time-pinned service responses."""
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect
from browser_financials import fixture


def check_residential_power(browser, local_server):
    with TemporaryDirectory() as root:
        fixture(Path(root))
        with local_server(Path(root)) as url:
            for width in (1280, 1440, 1920, 2560, 3440):
                check_width(browser, url, width)


def check_width(browser, url, width):
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    page.set_default_timeout(12000)
    day = {1920: "2026-12-22", 2560: "2026-12-24", 3440: "2027-01-25"}.get(width, "2026-12-19")
    page.clock.set_fixed_time(day + "T00:00:00Z")
    newer = day >= "2026-12-22"
    errors, calls = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    endpoint = "https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/series"

    def series(route):
        calls.append(route.request.url)
        if len(calls) in (1, 4):
            return route.abort()
        power = [None] if len(calls) == 2 else [["2026-10", 19.01]]
        rates = {"t3m": 4.39, "t2y": 4.71, "t10y": 4.90, "t30y": 5.30, "fedFunds": 4.14}
        if len(calls) == 2:
            rates.update(t10y=4.996, fedFunds=1e9)
        daily = {key: [["2026-12-16", value]] for key, value in rates.items()}
        route.fulfill(json={"checked": "2026-12-18T23:30:00Z",
                            "series": {"power": power, "cityPower": [["2026-10", 0.20]], **daily}},
                      headers={"Access-Control-Allow-Origin": "*"})

    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
    page.route(endpoint, series)
    page.goto(url)
    page.get_by_role("button", name="MACRO · Economy", exact=True).click()
    area = page.locator("#official-series")
    table = area.locator('[data-reference="power"]')
    direct = area.locator('[data-series="power"]')
    refresh = page.locator("#load-series")
    expect(area).to_contain_text("Indicator refresh unavailable")
    expect(table.locator("strong")).to_have_text("18.64" if newer else "18.17")
    expect(table).to_contain_text("2026-12-22" if newer else "2026-11-24")
    expect(table).to_contain_text("preliminary")
    if day >= "2027-01-25":
        expect(table).to_contain_text("newer issue due")
    else:
        expect(table).to_contain_text("2027-01-25" if newer else "2026-12-23")
    expect(table.locator("a")).to_have_attribute("href",
        "https://www.eia.gov/electricity/monthly/epm_table_grapher.php?t=epmt_5_03")
    expect(area.locator("[data-series]")).to_have_count(0)
    refresh.click()
    expect(area.locator('[data-series="cityPower"] strong')).to_have_text("0.2")
    expect(table).to_be_visible()
    expect(direct).to_have_count(0)
    curve = area.locator("#treasury-curve")
    cells = area.locator("#published-rates tbody tr td")
    expect(area.locator('[data-metric="t10y"]')).to_contain_text("fractions of a basis point")
    expect(area.locator('[data-metric="fedFunds"]')).to_contain_text("supported range")
    expect(cells).to_have_text(["2026-12-16", "4.39", "4.71", "—", "5.30", "—", "—", "—", "—"])
    expect(curve).to_be_hidden()
    refresh.click()
    expect(direct.locator("strong")).to_have_text("19.01")
    expect(cells).to_have_text(["2026-12-16", "4.39", "4.71", "4.90", "5.30", "4.14", "+19", "+51", "+40"])
    expect(curve).to_contain_text("+19 bp")
    expect(curve.locator("circle")).to_have_count(4)
    expect(table).to_have_count(0)
    refresh.click()
    expect(area).to_contain_text("Indicator refresh unavailable")
    expect(table).to_be_visible()
    expect(area.locator("[data-series]")).to_have_count(0)
    assert calls == [endpoint]*4, calls
    assert not errors, errors
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.close()
    print(width, "Residential power outage, malformed reply, recovery and isolation passed", flush=True)
