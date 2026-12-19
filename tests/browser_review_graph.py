"""Only loopback. Synthetic reviewer decisions never leave this disposable context."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Supply a loopback fixture URL")

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(6000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
        page.goto(url+"#exposure", wait_until="domcontentloaded")
        graph = page.locator("#exposure-edges")
        queue = page.locator("#exposure-candidate")
        worksheet = page.locator("#exposure-dependency")
        page.get_by_text("Review four SEC disclosures", exact=True).click()
        expect(queue.locator("option")).to_have_count(5)
        expect(graph.locator("article")).to_have_count(0)

        def decide(decision):
            page.locator("#exposure-reviewer").fill("Synthetic test")
            page.locator("#exposure-note").fill("Fixture decision only")
            page.locator("#exposure-attest").check()
            page.locator("#exposure-" + decision).click()

        decide("confirm")
        expect(graph).to_contain_text("13%")
        graph.get_by_text("Review dependency").click()
        for key, value in [
            ("Period start", "2025-01-01"), ("Period end", "2025-12-31"),
            ("Currency code", "USD"), ("Reporting scope", "Private fixture scope"),
            ("Denominator basis", "Synthetic sales"), ("Sales to buyer", "1"),
            ("Supplier revenue", "8"), ("Part disclosed UTC", "2026-03-01"),
            ("Total disclosed UTC", "2026-03-02"), ("Part source URL", "https://example.invalid/a"),
            ("Total source URL", "https://example.invalid/b"), ("Part filing location", "Test row A"),
            ("Total filing location", "Test row B"),
        ]:
            worksheet.get_by_label(key, exact=True).fill(value)
        worksheet.get_by_role("checkbox").check()
        worksheet.get_by_text("Calculate reviewed share").click()
        output = worksheet.get_by_role("status")
        expect(output).to_contain_text("12.50%")
        expect(output.locator("a")).to_have_count(2)
        assert not page.evaluate("JSON.stringify([localStorage,sessionStorage]).includes('Private fixture scope')")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if width == 1440 and len(sys.argv) > 2:
            page.locator("#exposure-graph").screenshot(path=sys.argv[2])
        worksheet.get_by_label("Reporting side").select_option("procurement")
        expect(worksheet.get_by_label("Buyer qualifying cost")).to_have_value("")
        expect(output).to_be_empty()
        expect(worksheet.get_by_role("checkbox")).not_to_be_checked()
        date = page.get_by_label("Graph through UTC")
        today = date.input_value()
        date.fill("2026-02-10")
        expect(worksheet).to_be_empty()
        expect(graph).to_be_empty()
        page.get_by_label("Review cutoff").select_option("now")
        expect(graph).to_contain_text("PACCAR")
        date.fill("2026-02-09")
        expect(graph).to_be_empty()
        date.fill(today)
        page.locator("#exposure-focal").select_option("0000075362")
        page.get_by_label("Traverse").select_option("out")
        expect(graph).to_be_empty()
        page.get_by_label("Traverse").select_option("in")
        expect(graph).to_contain_text("Cummins")
        decide("revoke")
        expect(graph).to_be_empty()
        page.get_by_label("Traverse").select_option("both")
        page.locator("#exposure-focal").select_option("0001811210")
        queue.select_option(index=2)
        decide("confirm")
        expect(graph.get_by_text("Review dependency")).to_have_count(0)
        queue.select_option(index=3)
        decide("confirm")
        graph.get_by_text("Trace cited path").click()
        expect(graph.locator("ol a")).to_have_count(2)
        expect(graph.locator("ol li").first).to_contain_text("owns")
        expect(graph.locator("ol li").last).to_contain_text("Panasonic")
        page.get_by_label("Maximum hops").select_option("1")
        expect(graph).not_to_contain_text("Panasonic")
        page.reload(wait_until="domcontentloaded")
        expect(graph).to_be_empty()
        page.get_by_text("Reopen browser reviews").click()
        page.locator("#exposure-focal").select_option("0001811210")
        expect(graph.locator("article")).to_have_count(2)
        page.locator("#exposure-clear").click()
        expect(graph).to_be_empty()
        expect(page.get_by_text("Reopen browser reviews")).to_be_disabled()
        assert not errors, errors
        print(width, "queue, decisions, evidence, cutoff, direction, path, private share and clear passed")
        page.close()
    browser.close()
