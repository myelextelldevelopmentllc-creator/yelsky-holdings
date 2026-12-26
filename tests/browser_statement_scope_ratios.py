"""Read-only, loopback-only 3M checks against December 25 SEC report data."""
import csv
import math
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def exercise(page):
    search = page.get_by_role("searchbox", name="Find company for financial model")
    search.fill("3M CO")
    page.get_by_role("button", name="Open model", exact=True).click()
    panel = page.locator("#annual-receipts")
    panel.locator("summary").first.focus()
    panel.locator("summary").first.press("Enter")
    view = panel.get_by_label("Statement view")
    view.select_option("Factors")
    rows = panel.locator("tbody tr")
    expect(rows).to_have_count(6)
    assert [rows.nth(i).locator("td").nth(3).inner_text() for i in range(6)] == [
        "5.6", "—", "—", "—", "—", "20.54"]
    assert rows.nth(1).locator("td").all_inner_texts()[2:5] == ["19.62", "—", "43.59"]
    date = panel.get_by_label("Factor filings before")
    date.fill("2025-02-05")
    note = panel.locator('a[href$="/000006674025000006/R12.htm"]')
    expect(note).to_have_count(0)
    date.fill("2025-02-06")
    expect(note.first).to_be_visible()
    date.fill("2026-12-25")
    view.select_option("Mix")
    panel.get_by_role("button", name="capex", exact=True).click()
    expect(panel).to_contain_text("Continuing and consolidated operations")
    with page.expect_download() as file:
        panel.get_by_role("button", name="Common-size CSV").click()
    with file.value.path().open(encoding="utf-8-sig", newline="") as stream:
        data = list(csv.DictReader(stream))
    held = [r for r in data if r["Period"][:4] in {"2022", "2023", "2024"} and
            (r["Statement"] == "Cash" or r["Line"] == "net_income")]
    assert len(held) == 18
    for r in held:
        assert r["% of base"] == r["Change pp"] == ""
        assert r["Review"] == "Continuing and consolidated operations"
        assert r["Amount USD"] and r["Base USD"] and r["Amount SEC index"] == r["Base SEC index"]
        assert r["Scope filed"] == "2025-02-05" and r["Scope accession"] == "0000066740-25-000006"
        assert r["Scope note"] == "https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/R12.htm"
    current = next(r for r in data if r["Line"] == "capex" and r["Period"] == "2025-12-31")
    assert math.isclose(float(current["% of base"]), 910 / 24948 * 100) and current["Change pp"] == ""
    page.keyboard.press("Control+k")
    query = page.locator("#terminal-command-query")
    query.fill("MMM FA")
    query.press("Enter")
    accounts = page.locator("#issuer-accounts")
    accounts.locator("summary").first.click()
    expect(accounts).to_contain_text("6 eligible fiscal ends")
    selector = accounts.get_by_label("Statement", exact=True)
    selector.select_option("ROE drivers")
    direct = accounts.locator("tbody tr").filter(has_text="Continuing and consolidated operations").first
    assert direct.locator("td").all_inner_texts()[:6] == [
        "2024-12-31", "—", "—", "—", "9.227401", "96.496705"]
    selector.select_option("Cash conversion")
    table = accounts.locator("details[open]").first
    margin = table.locator("tbody tr").filter(has_text="FCF margin").first
    assert margin.locator(":scope > td").all_inner_texts()[1:4] == ["5.595639", "—", "—"]
    cash = table.locator("tbody tr").filter(has_text="Free cash flow").first
    assert cash.locator(":scope > td").all_inner_texts()[1:4] == [
        "1,396,000,000", "638,000,000", "758,000,000"]
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")


def check(browser, origin, width):
    if urlsplit(origin).hostname != "127.0.0.1" or not origin.endswith("/"):
        raise ValueError("Supply a loopback SEC archive URL")
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
    try:
        page.goto(origin + "#models", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady === true", timeout=60000)
        exercise(page)
        assert not errors, errors
        print(width, "3M scope, direct returns, cash and 18 CSV exclusions passed", flush=True)
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium") or pw.chromium.executable_path)
        for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
            check(browser, sys.argv[1].rstrip("/") + "/", width)
        browser.close()
