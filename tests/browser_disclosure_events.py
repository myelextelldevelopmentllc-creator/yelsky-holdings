"""Desktop integration check against the local synthetic SEC report."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

def check_disclosure_events(browser, url, capture=None):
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
        public=page.locator("#public-filing-desk")
        shelf=public.locator("#workforce-filings")
        shelf.locator("summary").click()
        expect(shelf).to_contain_text("0 selected 8-K")
        scope=shelf.get_by_label("Workforce filing coverage")
        scope.select_option("all")
        expect(shelf).to_contain_text("10 selected 8-K")
        expect(shelf).not_to_contain_text("Enphase Energy")
        expect(shelf.get_by_text("Blaize Holdings",exact=True)).to_be_visible()
        receipt=shelf.get_by_role("link",name="0001467623-26-000052")
        expect(receipt).to_have_attribute("href",
            "https://www.sec.gov/Archives/edgar/data/1467623/000146762326000052/0001467623-26-000052-index.htm")
        expect(shelf.locator("tr").filter(has_text="Dropbox").get_by_text("8-K ↗")).to_have_attribute(
            "href","https://www.sec.gov/Archives/edgar/data/1467623/000146762326000052/dbx-20261028.htm")
        before=public.get_by_label("Filed before")
        history=shelf.locator("#workforce-history")
        expect(history.locator("tbody tr")).to_have_count(3)
        expect(history).to_contain_text("145 employees")
        expect(history).not_to_contain_text("Timing and scope update")
        cost=history.get_by_role("link",name="0001193125-09-134215")
        expect(cost).to_have_attribute("href",
            "https://www.sec.gov/Archives/edgar/data/1011006/000119312509134215/0001193125-09-134215-index.htm")
        before.fill("2009-06-19")
        expect(cost).to_have_count(0)
        expect(history).to_contain_text("About 5%")
        expect(history).not_to_contain_text("22–27 million")
        before.fill("2009-06-20")
        expect(cost).to_have_count(1)
        expect(history).to_contain_text("Cost estimate only")
        expect(history.locator("tbody tr").last.locator("td").last).to_have_text("0001157523-09-002788")
        before.fill("2009-04-21")
        expect(history).to_have_count(0)
        before.fill("2026-10-28")
        expect(receipt).to_have_count(0)
        before.fill("2026-10-29")
        expect(receipt).to_have_count(1)
        scope.select_option("issuer")
        expect(shelf.locator("a")).to_have_count(0)
        expect(history).to_have_count(0)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"SEC workforce observations, sources and historical cutoff passed",flush=True)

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
        amend=sample("10-K/A","28","000001","The Company implemented a reduction in force affecting 80 employees.")
        prior=sample("10-K","21","000002","""The Company approved a reduction in force of 12%, effective immediately.</p>
<p>Suppliers may announce workforce reductions.</p>
<p>Our competitor implemented a work-force reduction.</p>
<p>The company may include a work force reduction next year.""")
        panel.get_by_label("EDGAR submissions").set_input_files([amend,prior])
        panel.get_by_text("Review events and covenants").click()
        expect(panel).to_contain_text("Relative date only")
        expect(panel).to_contain_text("Implementation wording")
        panel.get_by_label("Review 0000000321-26-000001",exact=False).select_option("Relevant")
        panel.get_by_text("Record source findings").last.click()
        panel.get_by_label("Prior filing").last.select_option("0000000321-26-000002")
        expect(panel.get_by_text("Earlier SEC index",exact=False)).to_have_attribute(
            "href",__import__("re").compile(".*0000000321-26-000002-index.htm$"))
        panel.get_by_label("Named party").last.fill("Synthetic issuer")
        panel.get_by_label("Finding",exact=True).last.fill("Implementation reported")
        panel.get_by_label("Exceptions or limits").last.fill("Date not confirmed")
        panel.get_by_label("Filing relationship").last.select_option("Scope unresolved")
        panel.get_by_text("Record finding",exact=True).last.click()
        expect(panel).to_contain_text("before linking a prior filing")
        panel.get_by_label("Filing relationship").last.select_option("Updates earlier terms")
        panel.get_by_text("Record finding",exact=True).last.click()
        expect(panel).to_contain_text("Select the earlier passage that supports this link.")
        expect(panel.locator("tbody")).to_have_count(0)
        passage = panel.get_by_label("Prior passage").last
        expect(passage.locator("option")).to_have_count(5)
        passage.select_option(index=4)
        expect(panel.get_by_text("Record source findings").last.locator("..")).to_contain_text(
            "Conditional · Issuer wording · Check qualification · The company may include")
        panel.get_by_label("Prior filing").last.select_option("")
        expect(passage).to_be_hidden()
        expect(panel.get_by_text("Earlier SEC index",exact=False)).to_have_count(0)
        panel.get_by_label("Prior filing").last.select_option("0000000321-26-000002")
        expect(passage).to_have_value("")
        passage.select_option(index=4)
        panel.get_by_text("Record finding",exact=True).last.click()
        expect(panel.locator("tbody")).to_contain_text("0000000321-26-000002 · 10-K · Item 1A · line 5")
        prior_link = panel.locator("tbody a")
        expect(prior_link).to_have_attribute("title","Earlier SEC index · filed 2026-10-21")
        expect(prior_link).to_have_attribute("href",
            "https://www.sec.gov/Archives/edgar/data/320193/000000032126000002/0000000321-26-000002-index.htm")
        panel.get_by_text("Record source findings").last.click()
        expect(passage).to_have_value("3")
        expect(panel.locator("tbody")).to_contain_text("Unknown")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        if width==1440 and capture:
            page.set_viewport_size({"width": width, "height": 1440})
            page.mouse.move(1,1)
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=capture)
            page.set_viewport_size({"width": width, "height": 960})
        expect(panel.locator("tbody")).to_contain_text("earlier passage marked Unchecked")
        previous=panel.get_by_label("Review 0000000321-26-000002",exact=False).last
        previous.select_option("Relevant")
        expect(panel.locator("tbody")).to_contain_text("earlier finding missing")
        worksheet=panel.get_by_text("Record source findings").nth(3).locator("..")

        def original(party):
            worksheet.locator("summary").click()
            worksheet.get_by_label("Named party").fill(party)
            worksheet.get_by_label("Finding",exact=True).fill("Possible plan")
            worksheet.get_by_label("Exceptions or limits").fill("Conditional")
            worksheet.get_by_label("Filing relationship").select_option("Original disclosure")
            worksheet.get_by_text("Record finding",exact=True).click()

        original("Different party")
        expect(panel.locator("tbody")).to_contain_text("named parties differ")
        original("Synthetic issuer")
        expect(panel.locator("tbody")).to_contain_text("Analyst chain to original · 1 link")
        previous.select_option("False positive")
        expect(panel.locator("tbody")).to_contain_text("earlier passage marked False positive")
        expect(panel.locator("tbody")).not_to_contain_text("Analyst chain to original")
        # Keep a notice or approval distinct from the actual effective date.
        dated=sample("8-K","28","000003","""On May 12, 2026, we notified staff of a reduction in force.</p>
<p>On 2026-09-24 we approved a plan to reduce our workforce by approximately 55 employees.</p>
<p>We announced a workforce reduction to be implemented on 2026-12-31.</p>
<p>We may cut jobs in a reduction in force effective July 10, 2026.</p>
<p>We entered into an amendment to the OCC consent order.</p>
<p>On May 13, 2026, conditions improved.""")
        panel.get_by_label("EDGAR submissions").set_input_files([dated])
        panel.get_by_text("Review events and covenants").click()
        expect(panel).to_contain_text("Notice date cue 2026-05-12")
        expect(panel).to_contain_text("Approval date cue 2026-09-24")
        expect(panel).to_contain_text("approximately 55 employees")
        expect(panel).not_to_contain_text("Effective 2026-05-12")
        expect(panel).not_to_contain_text("Effective 2026-09-24")
        expect(panel).to_contain_text("Planned implementation date cue 2026-12-31")
        expect(panel).not_to_contain_text("Effective 2026-12-31")
        expect(panel).not_to_contain_text("Effective 2026-07-10")
        kind=panel.get_by_label("Passage type")
        kind.select_option("Regulatory")
        expect(panel).to_contain_text("Amendment language")
        expect(panel).not_to_contain_text("Initiation language")
        kind.select_option("Tone")
        expect(panel).to_contain_text("Positive wording")
        expect(panel).not_to_contain_text("Approval date cue")
        panel.get_by_label("Filed through").fill("2026-10-26")
        expect(panel).not_to_contain_text("Positive wording")
        print(width, "Workforce dates, order amendments and tone isolation passed", flush=True)
        expect(panel.locator("table")).to_have_count(0)
        expect(panel.locator("a")).to_have_count(0)
        # The section and passage readers use a filed-through date.
        evidence=sample("8-K/A","22","000005","""</p><div>Item 2.05</div>
<div>Costs Associated with Exit or Disposal Activities</div>
<p>Our board approved the closure of a facility and associated exit costs.</p>
<div>Item 9.01. Financial Statements and Exhibits</div>
<p>Separate exhibit material""")
        panel.get_by_label("EDGAR submissions").set_input_files([evidence])
        panel.get_by_text("Read filing sections").click()
        panel.get_by_label("Disclosure topic").select_option(label="Exit or disposal activities")
        expect(panel).to_contain_text("Our board approved the closure")
        expect(panel).to_contain_text("Item 2.05 · normalized line")
        expect(panel).not_to_contain_text("Separate exhibit material")
        panel.get_by_label("Filed through").fill("2026-10-21")
        expect(panel).not_to_contain_text("Our board approved the closure")
        panel.get_by_text("Read filing sections").click()
        expect(panel).to_contain_text("Outside the filing cutoff")
        print(width,"Item 2.05 disclosure boundaries and amendment cutoff passed",flush=True)
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "Amendment lineage and party review passed", flush=True)
        page.close()


if __name__ == "__main__":
    url = sys.argv[1].rstrip("/") + "/"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        check_disclosure_events(browser, url, sys.argv[2] if len(sys.argv)>2 else None)
        browser.close()
