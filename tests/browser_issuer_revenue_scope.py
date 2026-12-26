"""Exercise the unchanged December 25 SEC archive with a local build."""
import csv
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check(browser, origin, width):
    if urlsplit(origin).hostname != "127.0.0.1" or not origin.endswith("/"):
        raise ValueError("Use a loopback archive URL")
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    page.set_default_timeout(15000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(origin) else route.abort())

    def download(button):
        with page.expect_download() as handle:
            button.click()
        with handle.value.path().open(encoding="utf-8-sig", newline="") as stream:
            return list(csv.DictReader(stream))

    try:
        page.goto(origin, wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady === true", timeout=60000)
        # CHE loses all four, MMM also loses Quality and Quantitative.
        # These weights use periods on opposite sides of the restatement.
        for strategy, count in [("quality", "769"), ("growth", "2,059"), ("quantitative", "1,347"),
                                ("turnaround", "1,379"), ("event_driven", "5,213")]:
            expect(page.locator(f"#strategy-grid [data-strategy={strategy}] .count")).to_have_text(count)
            if strategy in ("quality", "growth"):
                expect(page.locator("#" + strategy)).to_have_text(count)
        page.keyboard.press("Control+k")
        query = page.locator("#terminal-command-query")
        query.fill("CHE US Equity GP <GO>")
        query.press("Enter")
        rows = page.locator("#gp-history tbody tr")
        expect(rows).to_have_count(5)
        for i in range(1, 5):
            expect(rows.nth(i).locator("td").nth(1)).to_have_text("—")
        page.locator("#terminal-financial-metric").select_option("revenue", force=True)
        expect(page.locator("#gp-source")).to_contain_text("revenue")
        series = download(page.locator("#gp-output"))
        assert [(r["label"], float(r["value"])) for r in series] == [("2025-12-31", 2_529_978_000)]
        page.locator("#gp-facts").get_by_text("View SEC facts").click()
        accounts = page.locator("#issuer-accounts")
        accounts.locator("summary").first.click()
        scope = accounts.locator(".issuer-revenue")
        scope.locator("summary").click()
        expect(scope.locator("tbody tr")).to_have_count(6)
        expect(scope.locator("a")).to_have_count(18)
        export = scope.get_by_role("button", name="Export issuer revenue review")
        full = download(export)
        assert [int(r["Consolidated USD"]) // 1000 for r in full] == [
            2529978, 2431287, 2264417, 2134963, 2139261, 2079583]
        assert [r["Scope"] for r in full] == ["Consolidated"] + ["VITAS only"] * 5
        assert all(r["Issuer CIK"] == "0000019584" and r["Retained start"] == "" and
                   r["Filed"] < r["Filed before"] and r["Accepted"].startswith(r["Filed"]) and
                   int(r["VITAS USD"]) + int(r["Roto-Rooter USD"]) == int(r["Consolidated USD"])
                   for r in full)
        assert all(r["VITAS USD"] == r["Retained USD"] for r in full[1:])
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        cutoff = accounts.get_by_label("Filings before")
        for before, count in [("2026-02-27", 5), ("2025-02-28", 2), ("2023-02-27", 0),
                              ("2026-12-25", 6)]:
            cutoff.fill(before)
            if not count:
                expect(scope).to_have_count(0)
                expect(export).to_have_count(0)
                continue
            scope.locator("summary").click()
            expect(scope.locator("tbody tr")).to_have_count(count)
            if count == 2:
                subset = download(export)
                assert len(subset) == 2
                assert all(r["Filed"] < before == r["Filed before"] for r in subset)
                assert [r["Accession"] for r in subset] == ["0001562762-24-000045", "0001562762-23-000057"]
        assert not errors, errors
        print(width, "CHE chart, segment scope, filing cutoffs and three CSVs passed", flush=True)
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium") or pw.chromium.executable_path)
        for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
            check(browser, sys.argv[1].rstrip("/") + "/", width)
        browser.close()
