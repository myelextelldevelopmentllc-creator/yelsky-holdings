"""Local synthetic closes and a mock Notification API. Never change OS permissions."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use the loopback financials fixture")
mock = """
window.notices=[];window.requests=0;window.refuse=false;
window.Notification=class MockNotification {
  static permission="default";
  static async requestPermission() {
    window.requests++;
    return this.permission="granted";
  }
  constructor(title,options) {
    if (window.refuse) throw Error("Mock delivery failure");
    window.notices.push([title,options]);
  }
};
"""


def sample(route):
    response = route.fetch()
    data = response.json()
    for row in data["rows"]:
        row["market_price"] = dict(as_of="2026-11-16", source="Synthetic close", close=121,
                                   currency="USD", adjustment_policy="unadjusted")
    route.fulfill(response=response, json=data)


def open_rules(page):
    page.goto(url + "#terminal")
    page.locator("#terminal-alert-security option").first.wait_for(state="attached", timeout=20000)
    return show_rules(page)


def show_rules(page):
    if not page.locator(".terminal-toolbox").evaluate("e=>e.open"):
        page.locator(".terminal-toolbox summary").click()
    page.locator('[data-terminal-tab="alerts"]').click()
    return page.locator("#terminal-alert-list")


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        context = browser.new_context(viewport={"width": width, "height": 960}, service_workers="block")
        context.add_init_script(mock)
        context.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        context.route("**/index-data/*.json", sample)
        errors = []
        context.on("page", lambda page: page.on("pageerror", lambda e: errors.append(str(e))))
        p = context.new_page()
        p.set_default_timeout(5000)
        host = open_rules(p)
        p.locator("#terminal-alert-level").fill("120")
        save = p.locator("#terminal-alert-form button")
        save.click()
        expect(host).to_contain_text("Threshold met")
        expect(host).to_contain_text("Synthetic close")
        save.click()
        expect(host).to_contain_text("already saved")
        expect(host.get_by_text("Remove rule")).to_have_count(1)
        assert p.evaluate("[requests,notices.length]") == [0, 0]
        p.evaluate("window.refuse=true")
        host.get_by_text("Enable notices for this tab").click()
        expect(host).to_contain_text("Desktop notice unavailable")
        p.evaluate("window.refuse=false")
        show_rules(p)
        expect(host).to_contain_text("Desktop notice requested")
        assert p.evaluate("requests") == 1
        assert p.evaluate("notices") == [["YELSKY", {"body": "A snapshot rule matched. Open Price rules to review."}]]
        if width == 1440 and len(sys.argv) > 2:
            host.screenshot(path=sys.argv[2])
        show_rules(p)
        expect(host).to_contain_text("already checked")
        other = context.new_page()
        second = open_rules(other)
        second.get_by_text("Enable notices for this tab").click()
        expect(second).to_contain_text("already checked")
        assert other.evaluate("notices.length") == 0
        other.locator("#terminal-alert-level").fill("500")
        other.locator("#terminal-alert-form button").click()
        host.get_by_text("Remove rule").click()
        expect(host).to_contain_text("Saved rules changed")
        expect(host.get_by_text("Remove rule")).to_have_count(2)
        other.close()
        host.get_by_text("Turn off desktop notices").click()
        p.locator("#terminal-alert-level").fill("110")
        save.click()
        assert p.evaluate("notices.length") == 1
        p.evaluate('Notification.permission="denied"')
        show_rules(p)
        expect(host.get_by_text("Enable notices for this tab")).to_be_disabled()
        expect(host).to_contain_text("blocked by browser settings")
        assert p.evaluate("[requests,notices.length]") == [1, 1]
        p.evaluate('Notification.permission="granted";localStorage.setItem("yelsky.terminal.noticeReceipts","bad")')
        show_rules(p)
        host.get_by_text("Enable notices for this tab").click()
        expect(host).to_contain_text("Desktop notice unavailable")
        assert p.evaluate("notices.length") == 1
        p.evaluate("window.Notification=undefined")
        show_rules(p)
        expect(host).to_contain_text("unavailable in this browser")
        expect(host).to_contain_text("Threshold met")
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors, errors
        print(width, "opt-in, failure recovery, suppression across tabs, opt-out and denial passed")
        context.close()
    browser.close()
