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
        page.goto(url+"#investments")
        issuer = page.locator("#investment-security")
        issuer.select_option(label=issuer.locator("option",has_text="AAPL").first.inner_text())
        panel = page.locator("#proxy-review")
        panel.locator("summary").first.click()

        def document(form, day, code):
            text = f"""<SEC-HEADER>
CENTRAL INDEX KEY: 0000320193
ACCESSION NUMBER: 0001193125-26-{code}
FILED AS OF DATE: 202610{day}
CONFORMED SUBMISSION TYPE: {form}
</SEC-HEADER>
<DOCUMENT>
<TYPE>{form}
<SEQUENCE>1
<TEXT>
<p>Director nominees</p>
<table><tr><th>Name</th><th>Director since</th><th>Principal occupation</th></tr>
<tr><td>Example nominee</td><td>2022</td><td>Executive officer</td></tr></table>
<p>Summary compensation table</p>
<table><tr><th>Name and role</th><th>Year</th><th>Salary ($)</th><th>Stock awards ($)</th><th>Total ($)</th></tr>
<tr><td>Example CEO</td><td>2025</td><td>150,000</td><td>12,500</td><td>162,500</td></tr></table>
<table><tr><th>Name</th><th>Audit committee</th></tr><tr><td>Example nominee</td><td>Chair</td></tr></table>
<p>The audit committee met six times in this synthetic fiscal year.</p>
<img src="https://example.invalid/tracker">
</TEXT></DOCUMENT>"""
            return dict(name=code+".txt", mimeType="text/plain",buffer=text.encode())

        a=document("DEF 14A","21","000001")
        b=document("DEF 14A/A","28","000002")
        files=panel.get_by_label("EDGAR proxy files")
        run=panel.get_by_text("Read definitive proxies")
        files.set_input_files([a,b])
        run.click()
        expect(panel.locator("a")).to_have_count(2)
        expect(panel.locator("a").first).to_have_attribute(
            "href","https://www.sec.gov/Archives/edgar/data/320193/000119312526000002/0001193125-26-000002-index.htm")
        expect(panel).to_contain_text("Example nominee")
        topic=panel.get_by_label("Proxy topic")
        topic.select_option(label="Executive compensation")
        expect(panel).to_contain_text("162,500")
        expect(panel.locator("img")).to_have_count(0)
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        topic.select_option(label="Governance")
        expect(panel).to_contain_text("six times")
        view=panel.get_by_label("Disclosure view")
        view.select_option("Structured fields")
        expect(panel).to_contain_text("Chair")
        topic.select_option(label="Management and board")
        expect(panel).to_contain_text("Principal occupation")
        topic.select_option(label="Executive compensation")
        expect(panel).to_contain_text("162,500.00")
        expect(panel).to_contain_text("2025")
        if width==1440 and len(sys.argv)>3:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[3])
        panel.get_by_label("Filter disclosures").fill("unseen")
        expect(panel).to_contain_text("No supported fields")
        view.select_option("Source passages")
        expect(panel).to_contain_text("No match")
        panel.get_by_label("Filed through").fill("2026-10-27")
        expect(panel.locator("a")).to_have_count(0)
        run.click()
        expect(panel).to_contain_text("after the cutoff")
        files.set_input_files([a,a])
        run.click()
        expect(panel).to_contain_text("Duplicate proxy")
        files.set_input_files(a)
        run.click()
        expect(panel.locator("a")).to_have_count(1)
        issuer.select_option(label=issuer.locator("option", has_text="MSFT").first.inner_text())
        expect(panel.locator("a")).to_have_count(0)
        expect(files).to_have_value("")
        files.set_input_files(a)
        run.click()
        expect(panel).to_contain_text("must match")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
