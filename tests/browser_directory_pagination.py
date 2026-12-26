"""More than one page of securities, collisions, shortcuts and keyboard recovery."""
import json
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def control_header(route):
    # Issue the matching counts for the 81-class fixture. Keep the loader
    # and its rejection of truncated or wrong-build chunks intact.
    result = route.fetch()
    html = result.text()
    start = html.index("const report=") + len("const report=")
    manifest, length = json.JSONDecoder().raw_decode(html[start:])
    chunk, = manifest["row_chunks"]
    assert chunk["count"] == manifest["row_count"] == 2
    chunk["count"] = manifest["row_count"] = 82
    route.fulfill(response=result, body=html[:start] + json.dumps(manifest).replace("</", "<\\/") + html[start+length:])


def instrument_control(route):
    result = route.fetch()
    body = result.json()
    prototype = next(r for r in body["rows"] if r["ticker"] == "AAPL")
    body["rows"] = [dict(prototype, ticker=f"CLASS{index}", name=f"Listing candidate {index}")
                    for index in range(81)] + [r for r in body["rows"] if r["ticker"] == "MSFT"]
    route.fulfill(response=result, json=body)


def check(instance, width, origin):
    page = instance.new_page(viewport=dict(width=width, height=960), service_workers="block")
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
    page.route(origin, control_header)
    page.route(origin + "*-data/chunk-*.json", instrument_control)
    page.goto(origin)
    expect(page.locator("html:not([data-preparing])")).to_have_count(1, timeout=30000)
    assert page.evaluate("window.yelskyReportReady") is True
    page.keyboard.press("Control+k")
    query = page.locator("#terminal-command-query")
    pages = page.locator("#shell-command-pages")
    hits = page.locator("#terminal-command-results")
    status = page.locator("#shell-command-status")
    back = pages.get_by_role("button", name="Previous securities")
    more = pages.get_by_role("button", name="More securities")
    query.fill("CIK 320193 FA")
    expect(status).to_contain_text("1–40 of 81")
    expect(hits.locator("button")).to_have_count(40)
    expect(back).to_be_disabled()
    query.press("Alt+PageDown")
    expect(status).to_contain_text("41–80 of 81")
    expect(query).to_be_focused()
    expect(hits.get_by_text("CLASS40 ·")).to_be_visible()
    more.click()
    expect(query).to_be_focused()
    expect(more).to_be_disabled()
    expect(status).to_contain_text("81–81 of 81")
    expect(status).to_contain_text("Multiple exact")
    expect(hits.locator("button")).to_have_count(1)
    expect(hits).to_contain_text("CLASS80")
    query.press("Enter")
    expect(page.locator("#terminal-command")).to_be_visible()
    query.press("Alt+PageUp")
    expect(status).to_contain_text("41–80 of 81")
    back.click()
    expect(status).to_contain_text("1–40 of 81")
    more.click()
    query.fill("MSFT")
    expect(pages).to_be_hidden()
    expect(hits.locator("[aria-selected=true]")).to_contain_text("Microsoft")
    query.fill("CIK:320193")
    expect(status).to_contain_text("1–40 of 81")
    query.press("Alt+PageDown")
    query.press("Alt+PageDown")
    query.press("ArrowDown")
    expect(hits.locator("[aria-selected=true]")).to_contain_text("CLASS80")
    query.press("Enter")
    expect(page.locator("#terminal-selected")).to_contain_text("CLASS80")
    page.keyboard.press("Control+k")
    expect(pages).to_be_hidden()
    assert not errors, errors
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
    page.close()
    print(width, "81 classes, keyboard paging, explicit choice and reset passed", flush=True)


if __name__ == "__main__":
    url = sys.argv[1].rstrip("/") + "/"
    if urlsplit(url).hostname != "127.0.0.1":
        raise SystemExit("Use the two-issuer local fixture.")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        for size in (1440, 320, 390, 1280, 1920, 2560, 3440):
            check(browser, size, url)
        browser.close()
