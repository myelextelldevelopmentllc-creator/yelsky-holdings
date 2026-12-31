"""Desktop integration check against the local synthetic SEC report."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Run against the local Graphite fixture")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(4500)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url+"#models")
        page.get_by_role("button", name="Open model", exact=True).first.click()
        page.get_by_role("tab", name="Three-statement model").click()
        panel = page.locator("#deal-models")
        panel.locator("summary").click()
        run = panel.get_by_text("Run deal analysis")
        select = panel.get_by_label("Deal analysis", exact=True)

        def fill(values):
            fields = panel.locator("input")
            expect(fields).to_have_count(len(values) + 1)
            fields.first.fill("Synthetic scenario")
            for i, value in enumerate(values, 1):
                fields.nth(i).fill(str(value))
            run.click()

        fill([100, 5, 40, 5, 10, 10, "33,31.5", 10, 10])
        expect(panel).to_contain_text("41.421%")
        expect(panel).to_contain_text("2.0000×")
        expect(panel).to_contain_text("10.0000×")
        if width == 1440 and len(sys.argv) > 2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Annual cash flows").fill("1")
        expect(panel.locator("table")).to_have_count(0)
        run.click()
        expect(panel).to_contain_text("cannot cover interest")
        fill([100, 0, "0.000000001", 5, 0, 0, "0", 1, 1])
        expect(panel).to_contain_text("cannot cover interest")
        expect(panel.locator("table")).to_have_count(0)
        fill([100, 0, 0, 0, 0, 0, "0.000001", 0, 1])
        expect(panel.get_by_role("cell", name="1.000e-6", exact=True)).to_have_count(2)
        fill([100, 0, 60, 9, 0, 0, "65.4", 0, 1])
        expect(panel.get_by_role("cell", name="No finite IRR", exact=True)).to_have_count(3)
        expect(panel).not_to_contain_text("e-15")
        select.select_option(label="Sum of parts")
        fill([10, 25, 5, "Retail", 10, 10, 50, "Service", 20, 5, 100])
        expect(panel).to_contain_text("130.00")
        fill([10, 25, 5, "Retail", 10, 10, 50, "Service", 20, 0, 100])
        expect(panel).to_contain_text("positive segment multiple")
        expect(panel.locator("table")).to_have_count(0)
        fill([10, 25, 5, "Retail", 10, 10, 50, "Service", 20, 5, 100])
        expect(panel).to_contain_text("130.00")
        fill([0, 0, 0.3, "Retail", 0.1, 1, 100, "Service", 0.2, 1, 100])
        for row in ("Enterprise value", "Equity bridge"):
            expect(panel.get_by_role("row").filter(has_text=row).get_by_text("0.00", exact=True)).to_have_count(1)
        panel.get_by_text("Add segment").click()
        expect(panel.locator("table")).to_have_count(0)
        select.select_option(label="Cost of capital")
        fill([60, 40, 4, 5, 1.2, 6, 25])
        expect(panel).to_contain_text("7.800%")
        select.select_option(label="IRR and MOIC")
        fill([100, "0,121"])
        expect(panel).to_contain_text("10.000%")
        fill([100, "100"])
        expect(panel.get_by_role("cell", name="0.000%", exact=True)).to_have_count(1)
        fill([1000000000000000, "0.001"])
        expect(panel).to_contain_text("-100% < IRR < -99.999%")
        expect(panel).to_contain_text("<0.0001×")
        fill([100, "0,0"])
        expect(panel).to_contain_text("No finite IRR")
        fill([100, "0." + "0" * 330 + "1"])
        expect(panel).to_contain_text("too small")
        expect(panel.locator("table")).to_have_count(0)
        fill([100, "0,,121"])
        expect(panel.locator("table")).to_have_count(0)
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
