"""Exercise the curated NTRS bibliography in the local Graphite fixture."""
from urllib.parse import urlsplit

from playwright.sync_api import expect


def check_ntrs_citations(browser, url):
    if urlsplit(url).hostname != "127.0.0.1":
        raise SystemExit("Loopback fixture required")
    for width in (1280, 1440, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
        page.goto(url+"#desk")
        expect(page.locator("#monitor-body button").first).to_be_visible(timeout=90000)
        page.keyboard.press("Control+k")
        command = page.locator("#terminal-command-query")
        command.fill("AAPL BRAIN")
        command.press("Enter")
        panel = page.locator("#ntrs-citations")
        panel.locator("summary").click()
        links = panel.locator("a")
        expect(links).to_have_count(8)
        page.locator("#brain-thesis").fill("PRIVATE TEST")
        expect(panel).not_to_contain_text("PRIVATE TEST")
        query = panel.get_by_label("NTRS ID or keywords")
        query.fill("soybean Tucker")
        expect(links).to_have_count(1)
        expect(links).to_have_attribute("href", "https://ntrs.nasa.gov/citations/19780022696")
        expect(links).to_have_attribute("rel", "noopener noreferrer")
        panel.get_by_label("Catalog through").fill("2013-09-02")
        expect(links).to_have_count(0)
        panel.get_by_label("Catalog through").fill("2013-09-03")
        expect(links).to_have_count(1)
        query.fill("")
        panel.get_by_label("Document type").select_option("Conference paper")
        expect(links).to_have_count(1)
        expect(panel).to_contain_text("LANDSAT")
        expect(panel).to_contain_text("Public Use Permitted")
        panel.get_by_role("button", name="Reset citations").click()
        expect(links).to_have_count(8)
        expect(panel.locator("img,video,audio,iframe,input[type=file]")).to_have_count(0)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors, errors
        page.close()
        print(width, "NASA citation search, dates, source and isolation passed", flush=True)
