"""Desktop integration check against the local synthetic SEC report."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Run against the local Graphite fixture")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(4500)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url+"#models")
        page.get_by_role("button", name="Open model", exact=True).first.click()
        page.get_by_role("tab", name="Extended research").click()
        panel = page.locator("#sec-compare")
        panel.locator("summary").click()

        def filing(year, number, firm="23", extra="", issuer="0000320193", form="10-K", day=20):
            text = f"""<SEC-HEADER>
ACCESSION NUMBER: 0000000321-{year%100:02d}-{number:06d}
CONFORMED SUBMISSION TYPE: {form}
CONFORMED PERIOD OF REPORT: {year}0930
FILED AS OF DATE: {year}10{day}
CENTRAL INDEX KEY: 0000320193
</SEC-HEADER>
<DOCUMENT>
<TYPE>{form}
<SEQUENCE>1
<TEXT>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:x="http://www.xbrl.org/2003/instance"
 xmlns:i="http://www.xbrl.org/2013/inlineXBRL" xmlns:e="http://xbrl.sec.gov/dei/2025"
 xmlns:other="https://example.invalid/dei/2025"><body>
<i:header><i:resources>
<x:context id="annual"><x:entity>
<x:identifier scheme="http://www.sec.gov/CIK">{issuer}</x:identifier>
</x:entity><x:period><x:startDate>{year-1}-10-01</x:startDate>
<x:endDate>{year}-09-30</x:endDate></x:period></x:context>
</i:resources></i:header>
<i:nonNumeric name="e:AuditorName" contextRef="annual">Test &amp; Co {firm}</i:nonNumeric>
<i:nonNumeric name="e:AuditorLocation" contextRef="annual">Test City, NY</i:nonNumeric>
<i:nonNumeric name="e:AuditorFirmId" contextRef="annual">{firm}</i:nonNumeric>
<i:nonNumeric name="other:AuditorFirmId" contextRef="annual">666</i:nonNumeric>
<i:nonNumeric name="e:AuditorFirmId" contextRef="unrelated">777</i:nonNumeric>
{extra}
</body></html>
</TEXT>
</DOCUMENT>"""
            return dict(name=f"{year}-{number}.txt", mimeType="text/plain", buffer=text.encode())

        def run(*files):
            panel.get_by_label("EDGAR submissions").set_input_files(list(files))
            expect(panel.locator("table")).to_have_count(0)
            panel.get_by_role("button", name="Auditor history", exact=True).click()

        a = filing(2024, 1)
        b = filing(2025, 2)
        c = filing(2026, 3, "78")
        run(c, a, b)
        rows = panel.locator("tbody tr")
        expect(rows).to_have_count(3)
        expect(rows.first).to_contain_text("Test & Co 23")
        expect(rows.nth(1)).to_contain_text("Same firm ID")
        expect(rows.last).to_contain_text("Different firm ID")
        expect(rows.last.locator("a")).to_have_attribute(
            "href", "https://www.sec.gov/Archives/edgar/data/320193/000000032126000003/0000000321-26-000003-index.htm")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        if width == 1440 and len(sys.argv) > 2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            page.mouse.move(1, 1)
            panel.screenshot(path=sys.argv[2])

        run(a, c)
        expect(rows.last).to_contain_text("No comparable prior period")
        run(a, b, filing(2025, 4, form="10-K/A", day=21), c)
        expect(rows.nth(1)).to_contain_text("Review filing versions")
        expect(rows.nth(2)).to_contain_text("Review filing versions")
        expect(rows.last).to_contain_text("No comparable prior period")
        run(filing(2025, 5, extra='<i:nonNumeric name="e:AuditorFirmId" contextRef="annual">91</i:nonNumeric>'))
        expect(rows).to_contain_text("Conflicting auditor facts")
        expect(rows).not_to_contain_text("Test & Co")
        run(filing(2025, 6, issuer="0000789019"))
        expect(rows).to_contain_text("No eligible auditor facts")
        run(filing(2025, 7, form="10-Q"))
        expect(panel).to_contain_text("Auditor history requires")
        run(c)
        expect(rows).to_have_count(1)
        panel.get_by_label("Filed through").fill("2026-10-19")
        expect(panel.locator("a")).to_have_count(0)
        run(a, c)
        expect(panel).to_contain_text("Outside the filing cutoff")
        expect(panel.locator("a")).to_have_count(0)
        assert not errors, errors
        print(width, "auditor history, versions, missing and conflicting facts, source and cutoff passed")
        page.close()
    browser.close()
