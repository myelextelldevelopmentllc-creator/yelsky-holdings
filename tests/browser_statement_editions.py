"""Real annual statement observations on a loopback Graphite shell."""
import csv
import io
from pathlib import Path
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check(browser, origin, width, screenshots=None):
    page = browser.new_page(viewport={"width": width, "height": 920}, service_workers="block")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
    page.goto(origin + "#identity", wait_until="domcontentloaded")
    panel = page.locator("#statement-editions")
    summary = panel.locator(":scope > summary")
    summary.focus()
    summary.press("Enter")
    rows = panel.locator("tbody tr")
    status = panel.get_by_role("status")
    save = panel.get_by_role("button", name="Export filing history")
    expect(rows).to_have_count(15)
    expect(panel.locator("input[type=file]")).to_have_count(0)
    assert not page.evaluate("document.documentElement.scrollWidth > innerWidth + 1")
    expect(rows.first).to_contain_text("331,839")
    expect(rows.first).to_contain_text("USD")
    expect(rows.first.locator("a").first).to_have_attribute(
        "href", "https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/R2.htm")
    through = panel.get_by_label("Public through", exact=True)
    select = panel.get_by_label("Statement issuer")
    select.select_option("0000924613")
    expect(rows).to_have_count(9)
    expect(panel.locator('a[href*="/789019/"]')).to_have_count(0)
    through.fill("2025-03-12")
    expect(rows).to_have_count(3)
    expect(rows.first).to_contain_text("22,258")
    expect(panel.locator('a[href*="000092461325000008"]')).to_have_count(0)
    through.fill("2025-03-13")
    expect(rows).to_have_count(6)
    expect(rows.nth(1)).to_contain_text("-1,120")
    expect(rows.nth(1).locator("a").last).to_have_attribute(
        "href", "https://www.sec.gov/Archives/edgar/data/924613/000092461324000013/0000924613-24-000013-index.htm")
    expect(panel).to_contain_text("discontinued sales")
    if screenshots:
        summary.evaluate("element => element.scrollIntoView({block: 'start'})")
        page.screenshot(path=screenshots / f"editions-{width}.png")
    panel.get_by_label("Filing history", exact=True).select_option("latest")
    expect(rows).to_have_count(4)
    with page.expect_download() as download:
        save.click()
    data = list(csv.DictReader(io.StringIO(download.value.path().read_text(encoding="utf-8-sig"))))
    assert len(data) == 4 and len(data[0]) == 27
    assert [x["Reported amount"] for x in data] == ["19220", "21138", "23761", "22202"]
    assert [x["Change vs prior edition"] for x in data] == ["", "-1120", "-1150", ""]
    assert all(x["Public through"] == "2025-03-13" and x["Currency"] == "EUR" for x in data)
    panel.get_by_label("Availability", exact=True).select_option("known")
    known = panel.get_by_label("Recorded through", exact=True)
    known.fill("2026-12-25")
    expect(rows).to_have_count(0)
    expect(panel.locator("a")).to_have_count(0)
    expect(save).to_be_disabled()
    known.fill("2026-12-26")
    expect(rows).to_have_count(4)
    select.select_option("0001000184")
    expect(rows).to_have_count(0)
    through.fill("2026-02-26")
    expect(rows).to_have_count(3)
    expect(rows.first).to_contain_text("36,800")
    expect(panel.locator('a[href*="/924613/"]')).to_have_count(0)
    through.fill("2099-12-31")
    expect(status).to_contain_text("before the report cutoff")
    expect(save).to_be_disabled()
    expect(panel.locator("a")).to_have_count(0)
    assert not errors, errors
    page.close()
    print(f"Annual editions, release cutoffs, context switch and export passed at {width}", flush=True)


if __name__ == "__main__":
    url = sys.argv[1].rstrip("/") + "/"
    if urlsplit(url).hostname != "127.0.0.1":
        raise SystemExit("Use a local report.")
    folder = Path(sys.argv[2]) if len(sys.argv) > 2 else None
    if folder:
        folder.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=shutil.which("chromium"))
        for screen in (1280, 1440, 1920, 2560, 3440, 320, 390):
            check(chromium, url, screen, folder)
        chromium.close()
