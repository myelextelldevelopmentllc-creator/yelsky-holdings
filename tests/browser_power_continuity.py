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
    page.clock.set_fixed_time("2026-12-24T00:00:00Z" if width == 3440 else "2026-12-19T00:00:00Z")
    errors, calls = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    endpoint = "https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/series"

    def series(route):
        calls.append(route.request.url)
        if len(calls) in (1, 4):
            return route.abort()
        power = [None] if len(calls) == 2 else [["2026-10", 19.01]]
        route.fulfill(json={"checked": "2026-12-18T23:30:00Z",
                            "series": {"power": power, "cityPower": [["2026-10", 0.20]]}},
                      headers={"Access-Control-Allow-Origin": "*"})

    page.route(endpoint, series)
    page.goto(url)
    page.get_by_role("button", name="MACRO · Economy", exact=True).click()
    area = page.locator("#official-series")
    table = area.locator('[data-reference="power"]')
    direct = area.locator('[data-series="power"]')
    refresh = page.locator("#load-series")
    expect(area).to_contain_text("Indicator refresh unavailable")
    expect(table.locator("strong")).to_have_text("18.17")
    expect(table).to_contain_text("2026-11-24")
    if width == 3440:
        expect(table).to_contain_text("newer issue due")
    expect(table.locator("a")).to_have_attribute("href",
        "https://www.eia.gov/electricity/monthly/epm_table_grapher.php?t=epmt_5_03")
    expect(area.locator("[data-series]")).to_have_count(0)
    refresh.click()
    expect(area.locator('[data-series="cityPower"] strong')).to_have_text("0.2")
    expect(table).to_be_visible()
    expect(direct).to_have_count(0)
    refresh.click()
    expect(direct.locator("strong")).to_have_text("19.01")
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
