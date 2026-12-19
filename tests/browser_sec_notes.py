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

        def context(name, axis=None, member=None, instant=False):
            segment = (f'<x:segment><d:explicitMember dimension="g:{axis}">co:{member}</d:explicitMember></x:segment>'
                       if axis else "")
            period = ("<x:instant>2026-09-30</x:instant>" if instant else
                      "<x:startDate>2025-10-01</x:startDate><x:endDate>2026-09-30</x:endDate>")
            return (f'<x:context id="{name}"><x:entity><x:identifier scheme="http://www.sec.gov/CIK">'
                    f'0000320193</x:identifier>{segment}</x:entity><x:period>{period}</x:period></x:context>')

        def fact(ref, value, tag="Revenues", unit="USD"):
            return (f'<ix:nonFraction name="g:{tag}" contextRef="{ref}" unitRef="{unit}" '
                    f'scale="3" decimals="-3">{value}</ix:nonFraction>')

        def doc(extra=""):
            return f"""<SEC-HEADER>
ACCESSION NUMBER: 0000000321-26-000001
CONFORMED SUBMISSION TYPE: 10-K
CONFORMED PERIOD OF REPORT: 20260930
FILED AS OF DATE: 20261028
CENTRAL INDEX KEY: 0000320193
</SEC-HEADER>
<DOCUMENT>
<TYPE>10-K
<SEQUENCE>1
<TEXT>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:x="http://www.xbrl.org/2003/instance"
 xmlns:d="http://xbrl.org/2006/xbrldi" xmlns:ix="http://www.xbrl.org/2013/inlineXBRL"
 xmlns:g="http://fasb.org/us-gaap/2026" xmlns:co="https://example.invalid/issuer"
 xmlns:iso="http://www.xbrl.org/2003/iso4217"><body>
<ix:header><ix:resources>
<x:unit id="USD"><x:measure>iso:USD</x:measure></x:unit>
<x:unit id="EUR"><x:measure>iso:EUR</x:measure></x:unit>
{context("all")}{context("today",instant=True)}
{context("north","StatementGeographicalAxis","NorthMember")}
{context("retail","StatementBusinessSegmentsAxis","RetailMember")}
{context("other","StatementBusinessSegmentsAxis","OtherMember")}
{context("custom","IssuerSpecificAxis","UnsupportedMember")}
</ix:resources></ix:header>
{fact("all","1,000")}{fact("retail",600)}{fact("other",400)}{fact("north",700)}
{fact("custom",999)}{fact("all",999,unit="EUR")}
{fact("today",225,"LongTermDebtMaturitiesRepaymentsOfPrincipalInYearTwo")}
{fact("all",42,"ShareBasedCompensation")}
{fact("today",999,"ShareBasedCompensation")}{extra}
</body></html>
</TEXT>
</DOCUMENT>"""

        files = panel.get_by_label("EDGAR submissions")
        run = panel.get_by_text("Annual XBRL notes",exact=True)

        def load(text):
            files.set_input_files(dict(name="test.txt", mimeType="text/plain", buffer=text.encode()))
            run.click()

        load(doc())
        expect(panel.locator("tbody tr")).to_have_count(6)
        expect(panel).to_contain_text("residual 300,000")
        expect(panel).to_contain_text("residual 0")
        expect(panel).to_contain_text("42,000")
        expect(panel).to_contain_text("225,000")
        expect(panel).not_to_contain_text("999,000")
        if width == 1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        load(doc(fact("retail",599)))
        expect(panel).to_contain_text("Conflicting values")
        expect(panel.locator("table")).to_have_count(0)
        load(doc().replace(fact("all","1,000"),""))
        expect(panel).to_contain_text("residual Unavailable")
        load(doc().replace("2025-10-01","2026-07-01"))
        expect(panel.locator("tbody tr")).to_have_count(1)
        load(doc().replace("http://www.sec.gov/CIK","http://example.invalid"))
        expect(panel).to_contain_text("No supported annual")
        load(doc().replace("<html ", "<!DOCTYPE html><html "))
        expect(panel).to_contain_text("without DTDs")
        panel.get_by_label("Filed through").fill("2026-10-27")
        load(doc())
        expect(panel).to_contain_text("Outside the filing cutoff")
        expect(panel.locator("a")).to_have_count(0)
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
