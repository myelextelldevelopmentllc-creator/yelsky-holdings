"""Loopback-only desktop publication monitor with a controlled clock and responses."""
from datetime import datetime, timezone
from urllib.parse import urlsplit
import json
import shutil
import sys

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use a loopback SEC fixture")

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.clock.install(time=datetime(2026, 12, 22, tzinfo=timezone.utc))
        errors, requests = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.context.add_cookies([{"url": url, "name": "private", "value": "fixture"}])
        html = page.goto(url+"#news").text()
        panel = page.locator("#filing-monitor")
        panel.locator("summary").click()
        report = json.loads(next(s for s in html.splitlines() if s.startswith("const report=")).split("=", 1)[1].rstrip(";"))
        original = [report["as_of"], report["snapshot_id"]]
        through = panel.get_by_label("Through", exact=True).input_value()
        manifest = dict(as_of=original[0], snapshot_id=original[1], sec_issuers=4471,
                        release_policy="sec_issuers_v1",
                        latest=dict(filings="2026-11-14", financial_facts="2026-11-15"))

        def respond(route):
            requests.append(route.request)
            route.fulfill(json=manifest)

        page.route("**/refresh.json*", respond)
        opt = panel.get_by_label("Hold current snapshot")
        expect(opt).not_to_be_checked()
        panel.get_by_label("Issuer", exact=True).fill("MSFT")
        assert not requests
        opt.check()
        page.clock.fast_forward(60100)
        expect(panel).to_contain_text("Same SEC snapshot")
        assert len(requests) == 1, [r.url for r in requests]
        first = requests[0]
        assert first.url == url+"refresh.json" and first.method == "GET"
        assert not {"cookie", "authorization", "referer"}.intersection(first.all_headers())
        manifest.update(as_of="2026-12-21", snapshot_id="b"*64, screen_runs={"test":"changed"})
        page.clock.fast_forward(60100)
        expect(panel).to_contain_text("Later cutoff available")
        expect(panel.get_by_label("Through", exact=True)).to_have_value(through)
        expect(panel.get_by_label("Issuer", exact=True)).to_have_value("MSFT")
        manifest["release_policy"] = "unverified"
        page.clock.fast_forward(60100)
        expect(panel).to_contain_text("unavailable or invalid")
        expect(opt).to_be_checked()
        assert len(requests) == 3 and not errors, errors
        panel.locator("summary").click()
        expect(opt).not_to_be_checked()
        panel.locator("summary").click()
        expect(panel).to_contain_text("Automatic refresh enabled")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        manifest["release_policy"] = "sec_issuers_v1"
        with page.expect_navigation(timeout=10000):
            page.clock.fast_forward(60100)
        assert len(requests) == 4 and not errors, errors
        page.wait_for_function("window.yelskyReportReady === true")
        page.evaluate("""() => {
          const number=document.createElement('input');
          number.type='number';
          document.getElementById('valuation-studio').append(number);
          number.dispatchEvent(new Event('input',{bubbles:true}));
        }""")
        page.clock.fast_forward(60100)
        expect(page.locator("#report-load-status")).to_contain_text("Your edited model has been kept open")
        assert len(requests) == 5 and not errors, errors
        print(width, "draft protected, single check, privacy, later cutoff, invalid manifest, resume and reload passed")
        page.close()
    browser.close()
