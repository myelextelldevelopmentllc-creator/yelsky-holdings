"""Regression for switching between the function directory and Classic search."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check(instance, width, origin, archive):
    page = instance.new_page(viewport=dict(width=width, height=960), service_workers="block")
    page.set_default_timeout(15000)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
    page.goto(origin)
    expect(page.locator("html:not([data-preparing])")).to_have_count(1, timeout=90000)
    assert page.evaluate("window.yelskyReportReady") is True
    dialog = page.locator("#terminal-command")
    query = page.locator("#terminal-command-query")
    actions = page.locator("#terminal-command-results")
    switch = page.locator("#shell-switch")
    selected = page.locator("#terminal-selected")
    page.keyboard.press("Control+k")
    query.fill("MSFT FA")
    query.press("Enter")
    expect(selected).to_contain_text("MSFT")
    if not switch.is_visible():
        page.locator("#shell-mobile-nav").click()
    switch.click()
    expect(switch).to_have_attribute("aria-pressed", "false")
    page.keyboard.press("Control+k")
    expect(query).to_have_value("")
    page.keyboard.type("AAPL")
    expect(query).to_have_value("AAPL")
    expect(actions.get_by_role("button").first).to_contain_text("0000320193")
    query.fill("AAPL@NASDAQ")
    query.press("Enter")
    expect(dialog).to_be_hidden()
    expect(selected).to_contain_text("AAPL")
    expect(page.locator("#main-content")).to_be_focused()
    page.reload()
    expect(page.locator("html:not([data-preparing])")).to_have_count(1, timeout=90000)
    expect(page.locator("html")).to_have_attribute("data-shell", "classic")
    expect(page.locator("#terminal-command-open")).to_have_attribute("aria-keyshortcuts", "Control+k Meta+k")
    page.keyboard.press("Control+k")
    expect(page.locator("#shell-command-help")).to_be_hidden()
    expect(page.locator("#shell-command-status")).to_be_hidden()
    query.fill("AAPL@NASDAQ")
    query.press("Enter")
    expect(selected).to_contain_text("AAPL")
    expect(page.locator("#main-content")).to_be_focused()
    page.keyboard.press("Control+k")
    expect(query).to_have_value("")
    query.fill("CIK: 789019")
    expect(actions.get_by_role("button").first).to_contain_text("MSFT")
    query.fill("CIK 789019x")
    expect(actions.get_by_role("button")).to_have_count(0)
    expect(actions).to_contain_text("No matching")
    query.press("Enter")
    expect(dialog).to_be_visible()
    query.press("Escape")
    if archive:
        page.keyboard.press("Control+k")
        query.fill("CIK:1652044")
        expect(actions.get_by_role("button")).to_have_count(4)
        query.press("Enter")
        expect(dialog).to_be_visible()
        expect(selected).to_contain_text("AAPL")
        query.fill("bank")
        expect(actions).to_contain_text("1–12 of")
        actions.get_by_text("More listings", exact=True).click()
        expect(actions).to_contain_text("13–24 of")
        actions.get_by_text("Previous listings", exact=True).click()
        expect(actions).to_contain_text("1–12 of")
        page.keyboard.press("Escape")
    picker = page.locator(".security-picker")
    if not picker.evaluate("el=>el.open"):
        picker.locator("summary").first.click()
    find = page.locator("#terminal-search")
    hits = page.locator("#terminal-search-results")
    find.fill("CIK 789019")
    expect(hits.locator("button").first).to_contain_text("MSFT")
    hits.locator("button").first.click()
    expect(selected).to_contain_text("MSFT")
    if archive:
        # Selection closes the drawer. Paging must keep it open.
        expect(picker).to_have_js_property("open", False)
        picker.locator("summary").first.click()
        find.fill("bank")
        hits.get_by_text("More listings", exact=True).click()
        expect(page.locator("#terminal-search-count")).to_contain_text("31–60")
        hits.get_by_text("Previous listings", exact=True).click()
        expect(page.locator("#terminal-search-count")).to_contain_text("1–30")
    if not switch.is_visible():
        page.locator("#shell-mobile-nav").click()
    switch.click()
    page.keyboard.press("Control+k")
    expect(query).to_have_value("")
    expect(query).to_have_attribute("role", "combobox")
    query.fill("AAPL FA")
    query.press("Enter")
    expect(selected).to_contain_text("AAPL")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
    assert not errors, errors
    page.close()
    print(width, "Classic and directory handoff, CIK, venue, reset and keyboard passed", flush=True)


if __name__ == "__main__":
    url = sys.argv[1].rstrip("/") + "/"
    if urlsplit(url).hostname != "127.0.0.1":
        raise SystemExit("Use a local test report.")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        for size in (1440, 320, 390, 1280, 1920, 2560, 3440):
            check(browser, size, url, "--archive-dec25" in sys.argv)
        browser.close()
