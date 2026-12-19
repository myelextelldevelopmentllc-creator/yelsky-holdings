"""Run Atlas reference distances using the published Natural Earth points on loopback."""
import csv
import math
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Loopback only")

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        p = browser.new_page(viewport={"width":width, "height":960}, service_workers="block")
        p.set_default_timeout(15000)
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        p.goto(url+"#atlas", wait_until="domcontentloaded")
        panel = p.locator("#port-distance")
        panel.locator("summary").click(timeout=50000)
        expect(panel).to_contain_text("undated reference points")
        expect(panel.get_by_role("link", name="1,081 ports")).to_have_attribute(
            "href","https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_10m_ports.geojson")
        expect(panel.get_by_role("link", name="893 airports")).to_have_attribute(
            "href","https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_10m_airports.geojson")
        origin = panel.get_by_label("Find origin")
        origin.fill("Portland")
        expect(panel.get_by_label("Origin reference").locator("option")).to_have_count(5)
        expect(panel.locator("table")).to_have_count(0)
        origin.fill("changi")
        rows = panel.locator("tbody tr")
        expect(rows).to_have_count(8)
        expect(rows.first).to_contain_text("Singapore")
        expect(rows.first).to_contain_text("30.2")
        panel.get_by_text("Next distances",exact=True).click()
        expect(rows.first.locator("td").first).to_have_text("9")
        panel.get_by_text("Previous distances",exact=True).click()
        panel.get_by_label("Destination type").select_option("port")
        panel.get_by_label("Display unit").select_option("nmi")
        panel.get_by_label("Radius (km)").fill("31")
        expect(rows).to_have_count(1)
        expect(rows.first).to_contain_text("16.3")
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if width == 1440 and len(sys.argv)>2:
            panel.screenshot(path=sys.argv[2])
        with p.expect_download() as exported:
            panel.get_by_text("Export distances and coordinates").click()
        with open(exported.value.path(), encoding="utf-8-sig", newline="") as stream:
            record, = csv.DictReader(stream)
        assert record["origin"]=="Singapore Changi / SIN" and record["destination"]=="Singapore"
        assert record["reference_date"]=="Undated" and record["unit"]=="nmi"
        assert record["source"].endswith("ne_10m_ports.geojson")
        assert record["origin_source"].endswith("ne_10m_airports.geojson")
        assert math.isclose(float(record["distance"])*1.852,30.215,abs_tol=0.001)
        panel.get_by_label("Destination type").select_option("")
        rows.first.get_by_role("button").click()
        expect(rows.first).to_contain_text("Singapore Changi / SIN")
        panel.get_by_label("Find destination").fill("Heathrow")
        expect(rows).to_have_count(0)
        expect(panel.get_by_text("Export distances and coordinates")).to_have_count(0)
        panel.get_by_text("Reset distance search").click()
        panel.get_by_label("Origin type").select_option("manual")
        expect(origin).to_be_hidden()
        panel.get_by_label("Latitude (°)").fill("51.471")
        panel.get_by_label("Longitude (°)").fill("-0.4532")
        expect(rows.first).to_contain_text("Heathrow")
        expect(rows.first.locator("td").nth(5)).to_have_text("0.0")
        panel.get_by_label("Destination type").select_option("port")
        expect(rows.first).to_contain_text("London")
        expect(rows.first.locator("td").nth(5)).to_have_text("27.0")
        p.locator("#atlas-through").fill("2020-01-01")
        expect(rows.first).to_contain_text("London")
        panel.get_by_label("Latitude (°)").fill("91")
        expect(rows).to_have_count(0)
        panel.get_by_label("Longitude (°)").fill("-0.45329999")
        assert not p.evaluate("JSON.stringify([localStorage, sessionStorage]).includes('-0.45329999')")
        panel.get_by_text("Reset distance search").click()
        expect(panel.get_by_label("Longitude (°)")).to_have_value("")
        expect(p.locator("#atlas-layer")).to_have_value("World")
        assert p.locator("#atlas-map path").count() > 160
        assert not errors, errors
        print(width,"reference lookup, distances, units, paging, CSV, map isolation and reset passed",flush=True)
        p.close()
    browser.close()
