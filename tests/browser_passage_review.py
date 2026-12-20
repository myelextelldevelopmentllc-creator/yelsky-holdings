"""Desktop integration check against the local synthetic SEC report."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

def check_passage_review(browser, url, capture=None):
    if urlsplit(url).hostname != "127.0.0.1":
        raise SystemExit("Run against the local Graphite fixture")
    for width in (1440, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(12000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url+"#models")
        page.get_by_role("button", name="Open model", exact=True).first.click()
        page.get_by_role("tab", name="Extended research").click()
        panel = page.locator("#sec-compare")
        panel.locator("summary").click()

        def sample(form, day, tail, clause):
            text = f"""<SEC-HEADER>
ACCESSION NUMBER: 0000000321-26-{tail}
CONFORMED SUBMISSION TYPE: {form}
CONFORMED PERIOD OF REPORT: 20260930
FILED AS OF DATE: 202610{day}
CENTRAL INDEX KEY: 0000320193
</SEC-HEADER>
<DOCUMENT>
<TYPE>{form}
<SEQUENCE>1
<TEXT>
<div>Item 1A. Risk Factors</div>
<p>Synthetic disclosure about variable costs. {clause}</p>
<img src="https://example.invalid/image">
<div>Item 2. Properties</div>
</TEXT>
</DOCUMENT>"""
            return dict(name=tail+".txt", mimeType="text/plain", buffer=text.encode())
        a=sample("10-K/A","28","000001","We eliminated 200 positions effective 2026-10-20.")
        b=sample("10-K","21","000002","The FTC investigation was withdrawn. Margins improved. The leverage ratio must not exceed 3.5x unless waived.")
        panel.get_by_label("EDGAR submissions").set_input_files([a,b])
        run=panel.get_by_text("Review events and covenants")
        run.click()
        expect(panel).to_contain_text("200 positions")
        expect(panel).to_contain_text("Effective 2026-10-20")
        panel.get_by_label("Review 0000000321",exact=False).select_option("Relevant")
        expect(panel).to_contain_text("1 marked relevant")
        if width==1440 and capture:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=capture)
        panel.get_by_text("Record source findings").click()
        panel.get_by_label("Named party").fill("Synthetic issuer")
        panel.get_by_label("Finding",exact=True).fill("Workforce notice")
        panel.get_by_label("Exceptions or limits").fill("Scope requires review")
        panel.get_by_label("Filing relationship").select_option("Original disclosure")
        panel.get_by_text("Record finding",exact=True).click()
        expect(panel).to_contain_text("Review amendments separately")
        panel.get_by_label("Filing relationship").select_option("Updates earlier terms")
        panel.get_by_text("Record finding",exact=True).click()
        expect(panel.locator("tbody")).to_contain_text("Synthetic issuer")
        expect(panel.locator("tbody")).to_contain_text("2026-10-20")
        expect(panel.locator("tbody")).to_contain_text("Unresolved · no earlier passage linked")
        field=panel.get_by_label("Passage type")
        field.select_option("Regulatory")
        expect(panel).to_contain_text("Negation or withdrawal")
        field.select_option("Tone")
        expect(panel).to_contain_text("improved")
        field.select_option("Covenants")
        expect(panel).to_contain_text("Exception or waiver")
        expect(panel.locator("img")).to_have_count(0)
        expect(panel.locator("a")).to_have_attribute("href",__import__("re").compile(".*0000000321-26-000002-index.htm$"))
        panel.get_by_label("Filed through").fill("2026-10-27")
        expect(panel.locator("a")).to_have_count(0)
        expect(panel.locator("table")).to_have_count(0)
        run.click()
        expect(panel).to_contain_text("Outside the filing cutoff")
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "Unlinked amendment and passage review passed", flush=True)
        page.close()


if __name__ == "__main__":
    url = sys.argv[1].rstrip("/") + "/"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        check_passage_review(browser, url, sys.argv[2] if len(sys.argv)>2 else None)
        browser.close()
