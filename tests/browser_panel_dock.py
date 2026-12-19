"""Two local Graphite windows, identical SEC report, independent workspace preferences."""
import shutil
import sys
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use the local SEC fixture or approved local archive.")


def command(page, text):
    page.keyboard.press("Control+k")
    query = page.locator("#terminal-command-query")
    query.fill(text)
    query.press("Enter")
    expect(page.locator("#terminal-command")).to_be_hidden()


def shelf(page):
    if not page.locator("#shell-navigation").evaluate("e=>e.open"):
        page.locator("#shell-navigation summary").click()


def check(browser, width, height):
    context = browser.new_context(viewport={"width": width, "height": height}, service_workers="block")
    context.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
    context.set_default_timeout(20000)
    errors = []
    context.on("page", lambda tab: tab.on("pageerror", lambda exc: errors.append(str(exc))))
    other = context.new_page()
    other.goto(url)
    expect(other.locator("#monitor-body button").first).to_be_visible(timeout=45000)
    command(other, "MSFT FA")
    shelf(other)
    with context.expect_page() as opened:
        other.get_by_role("link", name="Open another workspace").click()
    page = opened.value
    expect(page.locator("#shell-window-link")).to_be_visible(timeout=45000)
    assert page.evaluate("window.opener===null")
    command(page, "AAPL FA")
    page.locator("#shell-research-group").select_option("A")
    page.locator("#shell-inspect").click()
    page.locator("#shell-inspector-group").select_option("A")
    inspector = page.locator("#shell-inspector")
    panel = page.locator("#view-terminal")
    edge = page.locator("#shell-dock")
    size = page.locator("#shell-size")
    expect(inspector).to_contain_text("AAPL")
    for side in ["left", "above", "below", "right"]:
        edge.select_option(side)
        box, work = inspector.bounding_box(), panel.bounding_box()
        assert box and work
        axis, dim = ("x", "width") if side in ("left", "right") else ("y", "height")
        first, second = (box, work) if side in ("left", "above") else (work, box)
        assert first[axis]+first[dim] <= second[axis]+1, (width, side, box, work)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), (width, side)
    size.press("End")
    expect(size).to_have_value("42")
    wide = inspector.bounding_box()["width"]
    size.press("Home")
    assert inspector.bounding_box()["width"] < wide
    size.press("ArrowRight")
    expect(size).to_have_value("21")
    inspector.get_by_role("button", name="Reset", exact=True).click()
    expect(size).to_have_value("25")
    edge.select_option("left")
    size.press("ArrowRight")
    shelf(page)
    name = page.locator("#shell-template-name")
    name.fill("Two screens")
    name.press("Enter")
    page.locator("#shell-navigation summary").click()
    tx, rx = [tab.locator("#shell-window-link") for tab in (other, page)]
    tx.select_option("sendA")
    rx.select_option("followB")
    expect(inspector).to_contain_text("AAPL")
    rx.select_option("followA")
    expect(inspector).to_contain_text("MSFT")
    expect(page.locator("#terminal-filing")).to_be_visible()
    assert page.url.endswith("#terminal")
    page.locator("#shell-inspector-group").select_option("B")
    command(other, "AAPL DES")
    expect(page.locator("#shell-company")).to_contain_text("AAPL")
    expect(inspector).to_contain_text("MSFT")
    expect(page.locator("#terminal-filing")).to_be_visible()
    page.locator("#shell-inspector-group").select_option("A")
    expect(inspector).to_contain_text("AAPL")
    assert not errors, errors
    if width == 1440 and len(sys.argv)>2:
        page.evaluate("""() => {
            window.scrollTo(0,0);
            document.getElementById("shell-status").textContent = "Synthetic SEC fixture · Desktop layout review";
        }""")
        page.screenshot(path=sys.argv[2])
    rx.select_option("")
    command(other, "MSFT FA")
    expect(other.locator("#shell-company")).to_contain_text("MSFT")
    expect(inspector).to_contain_text("AAPL")
    edge.select_option("right")
    size.press("Home")
    rx.select_option("followA")
    expect(inspector).to_contain_text("MSFT")
    page.reload()
    expect(rx).to_be_visible(timeout=45000)
    expect(rx).to_have_value("")
    command(page, "@saved Two screens")
    expect(edge).to_have_value("left")
    expect(size).to_have_value("26")
    expect(inspector).to_contain_text("AAPL")
    expect(rx).to_have_value("")
    assert not errors, errors
    print(width, "dock positions, keyboard size, saved layout, two windows, group isolation and opt-out passed", flush=True)
    context.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for dimensions in [(1440,900),(1280,800),(1920,1080),(2560,1440),(3440,1440)]:
        check(browser, *dimensions)
    browser.close()
