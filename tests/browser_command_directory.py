"""Desktop integration check against the local synthetic SEC report."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Run against the local Graphite fixture")


def ready(tab):
    # The dashboard removes this marker immediately before setting the ready flag.
    # Playwright's wait_for_function evaluates a string, blocked by the site CSP.
    expect(tab.locator("html:not([data-preparing])")).to_have_count(1, timeout=30000)
    assert tab.evaluate("window.yelskyReportReady") is True


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 1280, 1920, 2560, 3440):
        context = browser.new_context(viewport={"width": width, "height": 960}, service_workers="block")
        page = context.new_page()
        page.set_default_timeout(4500)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url)
        expect(page.locator("#monitor-body button").first).to_be_visible(timeout=30000)
        query=page.locator("#terminal-command-query")
        results=page.locator("#terminal-command-results")
        dialog=page.locator("#terminal-command")
        def open_query(text):
            page.keyboard.press("Control+k")
            query.fill(text)
            expect(query).to_be_focused()

        def choose(text):
            open_query(text)
            expect(results.locator("[aria-selected=true]")).to_have_count(1)
            query.press("Enter")
            expect(dialog).to_be_hidden()

        commands={"MON":"desk","ATLAS":"atlas","RISK":"risk","EQS":"universe","WATCH":"watchlist",
                  "DES":"terminal","BRAIN":"brain","JOURNAL":"investments","NEWS":"news","MODEL":"models",
                  "CAL":"calendar","METHOD":"methodology","HELP":"guide","DATA":"data","IDENTITY":"identity",
                  "SPLC":"exposure","STORE":"storage"}
        tabs={"DES":"snapshot","FA":"filing","CHECK":"check","GP":"charts","BRAIN":"brain","COMP":"compare",
              "JOURNAL":"investments","IDEAS":"ideas","PORT":"portfolio","ALERT":"alerts","SET":"settings"}
        # Atlas and Risk are reached through the function strip. Check the actual route and target.
        assert len(commands)==17
        assert set(page.locator("[data-terminal-tab]").evaluate_all("els=>els.map(el=>el.dataset.terminalTab)"))==set(tabs.values())
        for code,route in commands.items():
            choose(code)
            assert page.url.endswith("#"+route),(code,page.url)
            target={"watchlist":"universe","brain":"terminal","investments":"terminal","storage":"data"}.get(route,route)
            expect(page.locator("#view-"+target)).to_be_visible()
            expect(page.locator("[data-workspace]:visible")).to_have_count(1)
        for code,tab in tabs.items():
            choose(code)
            expect(page.locator('[data-terminal-panel="'+tab+'"]')).to_be_visible()
            expect(page.locator("[data-terminal-panel]:visible")).to_have_count(1)
        choose("MACRO")
        expect(page.locator("#official-series")).to_be_visible()
        choose("CIK 320193 FA")
        expect(page.locator("#terminal-selected")).to_contain_text("AAPL")
        expect(page.locator("#terminal-filing")).to_be_visible()
        open_query("?")
        first=query.get_attribute("aria-activedescendant")
        selected = results.locator("[aria-selected=true]")
        expect(selected).to_have_count(1)
        expect(selected).to_have_attribute("id", first)
        query.press("ArrowUp")
        last = query.get_attribute("aria-activedescendant")
        assert last and last != first
        expect(selected).to_have_attribute("id", last)
        query.press("ArrowDown")
        expect(query).to_have_attribute("aria-activedescendant", first)
        query.press("Control+End")
        expect(query).to_have_attribute("aria-activedescendant", last)
        query.press("Control+Home")
        expect(query).to_have_attribute("aria-activedescendant", first)
        expect(query).to_be_focused()
        query.press("PageDown")
        assert query.get_attribute("aria-activedescendant")!=first
        query.press("PageUp")
        expect(query).to_have_attribute("aria-activedescendant",first)
        query.fill("? GP")
        expect(results).to_contain_text("CHART / GP")
        if width==1440 and len(sys.argv)>2:
            dialog.screenshot(path=sys.argv[2])
        query.press("Escape")
        expect(dialog).to_be_hidden()
        expect(query).to_have_attribute("aria-expanded", "false")
        expect(page.locator("#terminal-command-open")).to_be_focused()
        print(width, "Directory arrows, active option and Escape focus restored", flush=True)

        shelf=page.locator("#shell-navigation")
        def expand():
            if not shelf.evaluate("el=>el.open"):
                shelf.locator("summary").click()

        def legacy():
            return page.evaluate("""() => Object.fromEntries(Object.entries(localStorage)
                 .filter(([key])=>!key.startsWith('yelsky.shell.v1.')))""")
        other=page.context.new_page()
        other.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        other.goto(url)
        ready(other)
        other.locator("#shell-navigation summary").click()
        before=legacy()
        expand()
        page.locator("#shell-pin-function").click()
        page.locator("#shell-pin-company").click()
        page.locator("#shell-pin-company").click()
        expect(page.locator("#shell-pins li")).to_have_count(2)
        expect(other.locator("#shell-pins li button")).to_have_count(page.locator("#shell-pins li button").count())
        assert legacy()==before
        page.locator("#shell-template-name").fill("Review desk")
        page.locator("#shell-template-name").press("Enter")
        page.reload()
        ready(page)
        choose("MSFT FA")
        expect(page.locator("#terminal-selected")).to_contain_text("MSFT")
        choose("@pins AAPL")
        expect(page.locator("#terminal-selected")).to_contain_text("AAPL")
        choose("@recent MSFT")
        expect(page.locator("#terminal-selected")).to_contain_text("MSFT")
        choose("@saved Review")
        expect(page.locator("#terminal-selected")).to_contain_text("AAPL")
        expect(page.locator("#terminal-filing")).to_be_visible()
        expand()
        before=legacy()
        for n in [1,0]:
            page.locator("#shell-pins button[aria-label]").first.click()
            expect(page.locator("#shell-pins li button")).to_have_count(2*n)
        expect(other.locator("#shell-pins li button")).to_have_count(page.locator("#shell-pins li button").count())
        assert legacy()==before
        page.reload()
        ready(page)
        open_query("@pins")
        expect(results).to_contain_text("No matching saved")
        query.press("Escape")
        other.close()
        def duplicate_symbol(route):
            response=route.fetch()
            data=response.json()
            for row in data["rows"]:
                if row["ticker"]=="MSFT":
                    row["ticker"]="AAPL"
            route.fulfill(response=response,json=data)
        page.route("**/chunk-*.json",duplicate_symbol)
        page.reload()
        ready(page)
        open_query("AAPL FA")
        expect(results.locator("[aria-selected=true]")).to_have_count(0)
        query.press("Enter")
        expect(dialog).to_be_visible()
        expect(page.locator("#shell-command-status")).to_contain_text("Multiple exact")
        query.press("ArrowDown")
        query.press("ArrowDown")
        expect(results.locator("[aria-selected=true]")).to_contain_text("0000789019")
        query.press("Enter")
        expect(page.locator("#terminal-selected")).to_contain_text("Microsoft")
        choose("AAPL@NASDAQ FA")
        expect(page.locator("#terminal-selected")).to_contain_text("Apple")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors,errors
        print(width,"17 routes, 11 tabs, command help, keyboard, pins, history and saved workspace passed")
        context.close()
    browser.close()
