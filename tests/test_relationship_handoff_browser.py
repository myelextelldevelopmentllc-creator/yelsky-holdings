"""Isolated review UI handoff regression; full dashboard suite remains separate."""
import json
import shutil
from pathlib import Path
import tempfile
import unittest


class HandoffBrowserTests(unittest.TestCase):
    def test_local_events_and_legacy_export(self):
        try:
            from playwright.sync_api import sync_playwright
        except ImportError:
            self.skipTest("Playwright optional outside interface CI")
        js=Path(__file__).resolve().parents[1]/"research"/"relationship_review.js"
        with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
            browser=p.chromium.launch(executable_path=shutil.which("chromium"))
            page=browser.new_page(accept_downloads=True)
            path=Path(tmp)/"test.html"
            path.write_text("""<select id="exposure-focal"></select><select id="exposure-candidate"></select>
            <div id="exposure-evidence"></div><section id="exposure-decision"></section>
            <div id="exposure-graph"><div id="exposure-edges"></div></div>
            <input id="exposure-reviewer"><textarea id="exposure-note"></textarea>
            <input id="exposure-attest" type="checkbox"><input id="exposure-import" type="file">
            <button id="exposure-confirm">confirm</button><button id="exposure-reject">reject</button>
            <button id="exposure-revoke">revoke</button><button id="exposure-export">legacy</button>
            <button id="exposure-handoff">handoff</button><button id="exposure-clear">clear</button>
            <div id="exposure-status"></div>""",encoding="utf-8")
            url = "https://review.invalid/test.html"
            page.route(url, lambda route: route.fulfill(path=path, content_type="text/html"))
            page.goto(url)
            page.add_script_tag(path=str(js))
            row=dict(candidate_id="c",source=dict(kind="issuer",cik="0000000001",name="Synthetic A"),
                     target=dict(kind="issuer",cik="0000000002",name="Synthetic B"),kind="supplies",
                     evidence_url="https://example.invalid/filing",evidence_label="Synthetic",
                     observed_at="2025-01-01T00:00:00Z",weight=None)
            packet=Path(tmp)/"candidate.json"
            packet.write_text(json.dumps(dict(format="yelsky-disclosed-relationships-v1",candidates=[row])))
            page.locator("#exposure-import").set_input_files(str(packet))
            page.wait_for_function("document.querySelector('#exposure-candidate').value === 'c'")
            page.locator("#exposure-reviewer").fill("Reviewer")
            page.locator("#exposure-note").fill("Synthetic review")
            page.locator("#exposure-attest").check()
            page.locator("#exposure-confirm").click()
            self.assertTrue(page.locator("#exposure-export").is_enabled())
            page.locator("#exposure-attest").check()
            page.locator("#exposure-revoke").click()
            self.assertTrue(page.locator("#exposure-export").is_disabled())
            with page.expect_download() as d:
                page.locator("#exposure-handoff").click()
            result=json.loads(d.value.path().read_text())
            self.assertEqual([e["decision"] for e in result["events"]],["confirmed","revoked"])
            self.assertEqual(len({e["event_id"] for e in result["events"]}),2)
            page.locator("#exposure-clear").click()
            self.assertTrue(page.locator("#exposure-handoff").is_disabled())
            browser.close()
