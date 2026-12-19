"""Check direct desktop navigation on a local Graphite publication."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Loopback reports only")


def check(browser, width):
    page = browser.new_page(viewport={"width":width, "height":960}, service_workers="block")
    page.set_default_timeout(12000)
    errors = []
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
    page.goto(url)
    expect(page.locator("#monitor-body button").first).to_be_visible(timeout=50000)
    query = page.locator("#terminal-command-query")
    options = page.locator("#terminal-command-results")
    shelf = page.locator("#shell-navigation")

    def search(text):
        page.keyboard.press("Control+k")
        query.fill(text)
        expect(query).to_be_focused()

    def choose(text):
        search(text)
        expect(options.locator("[aria-selected=true]")).to_have_count(1)
        query.press("Enter")
        expect(page.locator("#terminal-command")).to_be_hidden()

    def expanded():
        if not shelf.evaluate("el=>el.open"):
            shelf.locator("summary").click()

    def current(panel):
        host = page.locator("#"+panel)
        expect(host).to_be_visible()
        summary = host.locator(":scope > summary")
        if summary.count():
            expect(host).to_have_attribute("open","")
            expect(summary).to_be_focused()
        else:
            expect(host).to_be_focused()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")

    choose("AAPL FA")
    choose("Where can I find the yield for bonds?")
    current("bond-study")
    expanded()
    page.locator("#shell-pin-function").click()
    page.locator("#shell-template-name").fill("Fixed income")
    page.locator("#shell-template-name").press("Enter")
    search("@related")
    expect(options).to_contain_text("Bond yield")
    expect(options).to_contain_text("Debt search")
    expect(options).not_to_contain_text("Live transport")
    query.press("Control+End")
    expect(options.locator("button").last).to_have_attribute("aria-selected","true")
    query.press("Control+Home")
    expect(options.locator("button").first).to_have_attribute("aria-selected","true")
    query.press("Escape")
    choose("? debt search")
    current("debt-directory")
    # A same-route visit must remain distinguishable in browser history.
    page.go_back()
    current("bond-study")
    page.go_forward()
    current("debt-directory")
    choose("@recent bond yield")
    current("bond-study")
    choose("? implied volatility")
    current("option-risk")
    choose("@pins Bond")
    current("bond-study")
    choose("MSFT DES")
    expect(page.locator("#terminal-selected")).to_contain_text("MSFT")
    choose("? proxy review")
    current("proxy-review")
    expect(page.locator("#terminal-selected")).to_contain_text("MSFT")
    choose("@saved Fixed income")
    current("bond-study")
    choose("FA")
    expect(page.locator("#terminal-selected")).to_contain_text("AAPL")
    choose("? proxy review")
    current("proxy-review")
    expanded()
    page.locator("#shell-template-name").fill("Apple proxy")
    page.locator("#shell-template-name").press("Enter")
    choose("MSFT JOURNAL")
    journal = page.locator("#investment-security")
    expect(journal).to_have_value("0000789019:N:MSFT")
    choose("@saved Apple proxy")
    current("proxy-review")
    expect(journal).to_have_value("0000320193:NASDAQ:AAPL")
    page.go_back()
    expect(journal).to_have_value("0000789019:N:MSFT")
    page.go_forward()
    expect(journal).to_have_value("0000320193:NASDAQ:AAPL")
    choose("MSFT DES")
    choose("@recent proxy review")
    current("proxy-review")
    expect(journal).to_have_value("0000320193:NASDAQ:AAPL")
    choose("? pair devices")
    current("device-vault")
    search("private test phrase with no match")
    expect(options).to_contain_text("No matching")
    assert query.get_attribute("aria-activedescendant") is None
    query.press("Escape")
    assert not page.evaluate("JSON.stringify(localStorage).includes('private test phrase')")
    assert not errors,errors
    print(width,"desk navigation, context, saved targets and keyboard passed",flush=True)
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280,1440,1920,2560,3440):
        check(browser,width)
    browser.close()
