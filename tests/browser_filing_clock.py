"""Exercise linked, dated SEC evidence only on a local report."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Run on loopback only")
real = "--archive" in sys.argv
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width":width, "height":960}, service_workers="block")
        page.set_default_timeout(12000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        if not real:
            def fixture(route):
                response = route.fetch()
                packet = response.json()
                for year in packet["history"]:
                    for receipt in year["evidence"].values():
                        receipt["accession"] = "0000320193-26-000001"
                route.fulfill(response=response, json=packet)
            page.route(url+"index-financials/*.json", fixture)
        page.goto(url+"#news", wait_until="domcontentloaded")
        page.locator("#filing-monitor summary").first.wait_for(timeout=45000)
        page.locator("#graphite-functions").get_by_text("Monitor").click()
        page.locator("#monitor-search").fill("MSFT" if real else "AAPL",timeout=45000)
        page.locator("#monitor-body button").first.click()
        accounts = page.locator("#issuer-accounts")
        accounts.locator("summary").first.click()
        expect(accounts).to_contain_text("6 eligible fiscal ends")
        before = accounts.get_by_label("Filings before")
        through = page.locator("#filing-monitor").get_by_label("Through",exact=True)
        old = (before.input_value(), through.input_value())
        page.locator("#shell-inspect").click()
        clock = page.locator("#shell-filing-clock")
        clock.locator("summary").click()
        day = clock.locator("input")

        def apply(value):
            day.fill(value)
            clock.get_by_text("Link dates", exact=True).click()

        # Exercise a date field that copies its current value into a replacement
        # when switching issuers, even on branches without the optional digest.
        page.evaluate("""() => {
          const panel = document.createElement('details');
          panel.id = 'brain-filing-digest';
          const field = document.createElement('input');
          field.type = 'date';
          field.max = document.querySelector('#issuer-accounts input[type=date]').max;
          field.value = '2026-09-01';
          panel.append(field);
          document.body.prepend(panel);
        }""")
        digest = page.locator("#brain-filing-digest").first.locator("input[type=date]")
        apply("1999-12-31")
        expect(before).to_have_value("2000-01-01")
        expect(before).not_to_be_editable()
        expect(through).to_have_value("1999-12-31")
        expect(accounts).to_contain_text("0 eligible fiscal ends")
        expect(accounts.locator("table")).to_have_count(0)
        apply("2026-10-28")
        expect(before).to_have_value("2026-10-29")
        expect(through).to_have_value("2026-10-28")
        expect(accounts).to_contain_text("6 eligible fiscal ends" if real else "5 eligible fiscal ends")
        expect(digest).to_have_value("2026-10-29")
        digest.evaluate("""field => {
          const panel = field.parentElement, replacement = document.createElement('details');
          replacement.id = panel.id;
          const next = document.createElement('input');
          next.type = 'date';
          next.max = field.max;
          next.value = field.value;
          replacement.append(next);
          panel.replaceWith(replacement);
        }""")
        expect(digest).not_to_be_editable()
        apply("2099-11-01")
        expect(clock).to_contain_text("Still linked through 2026-10-28")
        expect(before).to_have_value("2026-10-29")
        clock.get_by_text("Unlink and restore").click()
        expect(digest).to_be_editable()
        expect(digest).to_have_value("2026-09-01")
        digest.evaluate("field=>field.parentElement.remove()")
        expect(before).to_be_editable()
        expect(before).to_have_value(old[0])
        expect(through).to_have_value(old[1])
        apply("2024-02-29")
        page.locator("#graphite-functions").get_by_text("Monitor").click()
        page.locator("#monitor-search").fill("AAPL" if real else "MSFT")
        page.locator("#monitor-body button").first.click()
        expect(before).to_have_value("2024-03-01")
        expect(before).not_to_be_editable()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        print(width, "links, inclusive cutoff, rejection, restore and issuer switch passed", flush=True)
        page.close()
    browser.close()
