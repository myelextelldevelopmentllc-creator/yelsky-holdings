"""Smoke-test V8 tokens, responsive controls and command focus on a local fixture."""
import re
import shutil
import sys
from time import perf_counter
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def luminance(rgb):
    def linear(v):
        v = int(v) / 255
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4

    parts = re.findall(r"\d+", rgb)
    assert len(parts) == 3, rgb
    return sum(k * linear(v) for k, v in zip((0.2126, 0.7152, 0.0722), parts))


def contrast(el):
    ink, paper = el.evaluate("e=>[getComputedStyle(e).color,getComputedStyle(e).backgroundColor]")
    lo, hi = sorted([luminance(ink), luminance(paper)])
    result = (hi + 0.05) / (lo + 0.05)
    assert result >= 4.5, (ink, paper, result)
    return round(result, 2)


def check(browser, url, width, height):
    page = browser.new_page(viewport=dict(width=width, height=height), service_workers="block")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
    start = perf_counter()
    page.goto(url)
    expect(page.locator("#monitor-body button").first).to_be_visible(timeout=30000)
    elapsed = round((perf_counter() - start) * 1000)
    active = page.locator('#graphite-functions button[aria-pressed=true]')
    heading = page.locator("#issuer-monitor th").nth(1)
    expect(active).to_have_css("background-color", "rgb(170, 150, 197)")
    expect(heading).to_have_css("color", "rgb(204, 141, 118)")
    ratios = [contrast(active), contrast(heading)]
    if width >= 1280:
        assert page.locator(".topline").bounding_box()["height"] <= 40
        assert page.locator("#graphite-functions button").evaluate_all(
            "items=>items.every(e=>e.scrollWidth<=e.clientWidth+1 && e.scrollHeight<=e.clientHeight+1)")
    search = page.locator("#global-search")
    search.focus()
    expect(search).to_have_css("caret-color", "rgb(170, 150, 197)")
    expect(search).to_have_css("outline-style", "solid")
    page.keyboard.press("Escape")
    page.keyboard.press("Control+k")
    command = page.locator("#terminal-command-query")
    expect(command).to_be_focused()
    expect(command).to_have_css("caret-color", "rgb(170, 150, 197)")
    for theme in ("dark", "light"):
        if theme == "light":
            page.locator("#theme-toggle").click()
            expect(page.locator("html")).to_have_attribute("data-theme", theme)
            ratios.append(contrast(active))
            page.keyboard.press("Control+k")
        command.fill("AAPL")
        results = page.locator("#terminal-command-results")
        expect(results.locator("button").first).to_be_visible()
        command.press("ArrowDown")
        selected = results.locator("button[aria-selected=true]")
        expect(selected).to_be_visible()
        ratios.append(contrast(selected))
        command.fill("")
        command.press("ArrowDown")
        ratios.append(contrast(results.locator("button[aria-selected=false]").first))
        page.keyboard.press("Escape")
    page.locator("#theme-toggle").click()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert not errors, errors
    print(width, height, "contrast", ratios, "local monitor ms", elapsed, flush=True)
    page.close()


if __name__ == "__main__":
    url = sys.argv[1].rstrip("/") + "/"
    if urlsplit(url).hostname != "127.0.0.1":
        raise SystemExit("Use the loopback SEC fixture")
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=shutil.which("chromium"))
        for size in [(1280, 800), (1366, 768), (1440, 900), (1920, 1080),
                     (2560, 1440), (3440, 1440), (960, 540)]:
            check(chromium, url, *size)
        chromium.close()
