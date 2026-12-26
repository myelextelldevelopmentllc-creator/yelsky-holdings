"""Exercise retained SEC indices on loopback, with an optional archived data replay."""
import argparse
import shutil
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check(browser, site, width, archive):
    context = browser.new_context(viewport={"width": width, "height": 960}, service_workers="block")
    page = context.new_page()
    page.set_default_timeout(25000)
    errors, navigations = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def handle(route):
        url = route.request.url
        if url.startswith(site):
            return route.continue_()
        if route.request.is_navigation_request() or "sec.gov" in url or "436133" in url:
            navigations.append(urlsplit(url).hostname)
        route.abort()

    context.route("**/*", handle)
    dialog = page.locator("#terminal-command")
    q = page.locator("#terminal-command-query")
    results = page.locator("#terminal-command-results")
    choices = results.locator("[role=option]")
    panel = page.locator("#terminal-filing")
    clock = page.locator("#shell-filing-clock")
    ms = "0001193125-26-436133"
    apple = "0000320193-26-000026" if archive else "0000320193-26-000001"
    quarter = "0000320193-26-000020"

    def search(command, label):
        page.keyboard.press("Control+k")
        q.fill(command)
        expect(results).to_contain_text(label)
        expect(q).to_be_focused()
        assert not results.evaluate("el => el.scrollWidth > el.clientWidth + 1")

    def choose(command, name, label, accession, suffix="htm"):
        search(command, label)
        expect(choices).to_have_count(1)
        q.press("Enter")
        expect(dialog).to_be_hidden()
        expect(panel.locator(":scope > h2")).to_contain_text(name)
        cik = 789019 if name == "MSFT" else 320193
        href = (f"https://www.sec.gov/Archives/edgar/data/{cik}/"
                f"{accession.replace('-', '')}/{accession}-index.{suffix}")
        link = panel.locator("a:focus")
        expect(link).to_have_attribute("href", href)
        expect(link).to_have_attribute("rel", "noopener noreferrer")
        expect(link).to_be_in_viewport()

    def through(day):
        if page.locator("#shell-inspector").is_hidden():
            page.locator("#shell-inspect").click()
        if not clock.evaluate("el => el.open"):
            clock.locator("summary").click()
        clock.locator("input").fill(day)
        clock.get_by_text("Link dates", exact=True).click()

    try:
        page.goto(site, wait_until="domcontentloaded")
        expect(page.locator("html:not([data-preparing])")).to_have_count(1, timeout=90000)
        search("SEC " + ms[:-1], "Use the full SEC accession")
        expect(choices).to_have_count(0)
        q.press("Escape")
        if archive:
            choose("SEC " + ms, "MSFT", "10-Q ended 2026-09-30", ms)
            expect(panel).to_contain_text("7,426,194,552")
            through("2026-10-27")
            expect(panel).not_to_contain_text(ms)
            search(ms, "No matching share or quarterly index")
            expect(choices).to_have_count(0)
            q.press("Escape")
            through("2026-10-28")
            choose(ms.replace("-", "") + " <GO>", "MSFT", "shares as of 2026-10-22", ms)
            choose(quarter, "AAPL", "10-Q ended 2026-06-27", quarter, "html")
            expect(panel).not_to_contain_text(ms)
            expect(panel).not_to_contain_text(apple)
            through("2026-11-03")
        choose("ACC " + apple, "AAPL", "shares as of 2026-10-23" if archive else "shares as of 2026-10-20", apple)
        expect(panel).not_to_contain_text(ms)
        if archive:
            expect(panel).to_contain_text("14,532,182,000")
            choose("ACCESSION " + ms, "MSFT", "filed 2026-10-28", ms)
            expect(panel).not_to_contain_text(apple)
            expect(panel).not_to_contain_text(quarter)
        else:
            search("MSFT FA", "MSFT")
            q.press("Enter")
            expect(panel.locator(":scope > h2")).to_contain_text("MSFT")
            expect(panel).not_to_contain_text(apple)
            expect(panel.locator('a[href*="000032019326000001"]')).to_have_count(0)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        assert len(context.pages) == 1 and not navigations and not errors, (navigations, errors)
        print(width, "archive" if archive else "fixture", "filing lookup, focus and issuer changes passed", flush=True)
    finally:
        context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--archive", action="store_true")
    args = parser.parse_args()
    if urlsplit(args.url).hostname != "127.0.0.1" or urlsplit(args.url).scheme != "http":
        parser.error("Use a local HTTP report")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium") or pw.chromium.executable_path)
        for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
            check(browser, args.url.rstrip("/") + "/", width, args.archive)
        browser.close()
