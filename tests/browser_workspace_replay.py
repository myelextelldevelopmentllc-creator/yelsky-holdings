"""Exercise the saved workspace with the local browser_financials.py fixture only."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check(browser, url, width):
    page = browser.new_page(viewport={"width": width, "height": 920}, service_workers="block")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
    page.set_default_timeout(7000)

    def command(text):
        page.keyboard.press("Control+k")
        query = page.locator("#terminal-command-query")
        expect(query).to_be_focused()
        query.fill(text)
        query.press("Enter")
        expect(page.locator("#terminal-command")).to_be_hidden()

    def shelf():
        if not page.locator("#shell-navigation").evaluate("e=>e.open"):
            page.locator("#shell-navigation summary").click()

    page.goto(url)
    expect(page.locator("#monitor-body button").first).to_be_visible()
    command("AAPL US Equity GP <GO>")
    expect(page.locator("#gp-plot output")).to_contain_text("2026-09-30")
    page.locator("#shell-research-group").select_option("A")
    page.locator("#shell-inspect").click()
    page.locator("#shell-inspector-group").select_option("A")
    inspector = page.locator("#shell-evidence")
    expect(inspector).to_contain_text("AAPL")
    shelf()
    page.locator("#shell-pin-function").click()
    page.locator("#shell-pin-company").click()
    page.locator("#shell-pin-company").click()
    expect(page.locator("#shell-pins li")).to_have_count(2)
    expect(page.locator("#shell-status")).to_contain_text("Already pinned")
    name = page.locator("#shell-template-name")
    for _ in range(2):
        name.fill("Annual review")
        name.press("Enter")
    expect(page.locator("#shell-status")).to_contain_text("already exists")
    expect(page.locator("#shell-templates li")).to_have_count(1)
    command("MSFT US Equity GP <GO>")
    expect(inspector).to_contain_text("MSFT")
    expect(inspector).not_to_contain_text("AAPL")
    expect(page.locator("#gp-facts")).not_to_contain_text("2026-10-20")
    page.go_back()
    expect(page.locator("#shell-company")).to_contain_text("AAPL")
    page.go_forward()
    expect(page.locator("#shell-company")).to_contain_text("MSFT")
    page.reload()
    expect(page.locator("#shell-pin-company")).to_be_attached()
    shelf()
    expect(page.locator("#shell-pins li")).to_have_count(2)
    page.locator("#shell-templates").get_by_text("Annual review", exact=True).click()
    expect(page.locator("#gp-plot output")).to_contain_text("2026-09-30")
    expect(page.locator("#shell-company")).to_contain_text("AAPL")
    expect(inspector).to_contain_text("AAPL")
    for panel in ("research", "inspector"):
        expect(page.locator(f"#shell-{panel}-group")).to_have_value("A")
    page.locator("#shell-inspector-group").select_option("B")
    command("MSFT US Equity GP <GO>")
    expect(page.locator("#shell-company")).to_contain_text("MSFT")
    expect(inspector).to_contain_text("AAPL")
    shelf()
    page.locator("#shell-pins li button").first.click()
    expect(page.locator("#shell-company")).to_contain_text("AAPL")
    expect(page.locator("#shell-recent")).to_contain_text("MSFT")
    for group in ("pins", "templates"):
        for _ in range(page.locator(f"#shell-{group} li button[aria-label^='Remove ']").count()):
            page.locator(f"#shell-{group} li button[aria-label^='Remove ']").first.click()
        expect(page.locator(f"#shell-{group}")).to_contain_text("None saved")
    page.reload()
    shelf()
    for group in ("pins", "templates"):
        expect(page.locator(f"#shell-{group}")).to_contain_text("None saved")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert not errors, errors
    print(width, "linked and independent inspectors, pins, browser history, template restore and removal passed")
    page.close()


if __name__ == "__main__":
    url = sys.argv[1].rstrip("/") + "/"
    if urlsplit(url).hostname != "127.0.0.1":
        raise SystemExit("Use the local SEC browser fixture.")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        for width in (1440, 390):
            check(browser, url, width)
        browser.close()
