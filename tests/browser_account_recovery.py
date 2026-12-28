"""Manual Access account sync with an intercepted loopback site and a local Worker."""
from contextlib import ExitStack
import json
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
import unittest
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from browser_financials import fixture

SITE = "http://127.0.0.1:8765/"
NOTE = "yelsky.note.device"
PINS = "yelsky.shell.v1.pins"
DATA = {
    NOTE: "initial", "yelsky.model.TEST": '{"amount":10}',
    "yelsky.watchlist.v1": '["TEST"]', "yelsky.terminal.ledger": "[]",
    "yelsky.brain.notes.1:NAS:TEST": '[{"note":"fixture"}]',
}
UPLOAD = "Upload browser research"
DOWNLOAD = "Download private research"


class AccountRecovery(unittest.TestCase):
    def setUp(self):
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)
        self.report = Path(self.stack.enter_context(TemporaryDirectory())).resolve()
        fixture(self.report)
        self.worker = subprocess.Popen(
            ["node", str(Path(__file__).with_name("account_recovery.mjs"))],
            text=True, stdin=subprocess.PIPE, stdout=subprocess.PIPE, env={"PATH": os.environ["PATH"]},
        )
        self.stack.callback(self.stop_worker)
        pw = self.stack.enter_context(sync_playwright())
        executable = pw.chromium.executable_path
        if not Path(executable).is_file():
            executable = shutil.which("chromium")
        self.browser = pw.chromium.launch(
            executable_path=executable, args=["--host-resolver-rules=MAP * ~NOTFOUND"],
        )
        self.stack.callback(self.browser.close)
        self.subjects = {1: "first", 2: "first", 3: "other", 4: None, 5: "outside"}
        self.events, self.errors = [], []

    def stop_worker(self):
        self.worker.stdin.close()
        self.worker.stdout.close()
        self.assertEqual(self.worker.wait(timeout=5), 0)

    def route(self, route, profile):
        req = route.request
        if not req.url.startswith(SITE):
            return route.abort()
        if req.url.startswith(SITE + "api/"):
            headers = {k: v for k, v in req.headers.items()
                       if k in ("origin", "content-type", "x-yelsky-account")}
            msg = dict(url=req.url, method=req.method, headers=headers,
                       body=req.post_data, subject=self.subjects[profile])
            self.worker.stdin.write(json.dumps(msg) + "\n")
            self.worker.stdin.flush()
            response = json.loads(self.worker.stdout.readline())
            self.events.append((profile, req.method, response["status"]))
            return route.fulfill(**response)
        path = (self.report / (urlsplit(req.url).path.strip("/") or "index.html")).resolve()
        if self.report in path.parents and path.is_file():
            return route.fulfill(path=path)
        return route.fulfill(status=404)

    def open_page(self, profile, width):
        context = self.browser.new_context(viewport={"width": width, "height": 900}, service_workers="block")
        self.stack.callback(context.close)
        context.route("**/*", lambda route: self.route(route, profile))
        page = context.new_page()
        page.on("pageerror", lambda error: self.errors.append(str(error)))
        page.on("dialog", lambda dialog: dialog.accept())
        page.set_default_timeout(10000)
        page.goto(SITE + "#storage")
        page.locator("#private-storage summary").first.click()
        return page

    @staticmethod
    def click(page, name, status):
        button = page.get_by_role("button", name=name, exact=True)
        button.click()
        expect(button).to_be_enabled(timeout=15000)
        expect(page.locator("#private-storage details").first).to_contain_text(status, timeout=15000)

    @staticmethod
    def store(page, values):
        page.evaluate("map=>Object.entries(map).forEach(([k,v])=>localStorage.setItem(k,v))", values)

    @staticmethod
    def get(page, name):
        return page.evaluate("k=>localStorage.getItem(k)", name)

    def test_manual_sync_and_account_recovery(self):
        first = self.open_page(1, 1440)
        self.store(first, {**DATA, PINS: '["private"]'})
        self.click(first, UPLOAD, "private records uploaded")
        second = self.open_page(2, 390)
        self.click(second, DOWNLOAD, "Reload to apply")
        for key, value in DATA.items():
            self.assertEqual(self.get(second, key), value)
        self.assertNotEqual(self.get(second, PINS), '["private"]')

        self.store(first, {NOTE: "edited"})
        self.click(first, UPLOAD, "private records uploaded")
        self.store(second, {NOTE: "unsaved"})
        self.click(second, UPLOAD, "Download and review")
        self.assertEqual(self.get(second, NOTE), "unsaved")

        self.subjects[2] = "other"
        before = len(self.events)
        self.click(second, DOWNLOAD, "another private account")
        self.assertEqual(len(self.events) - before, 1)
        self.assertEqual(self.get(second, NOTE), "unsaved")
        self.subjects[2] = "first"
        self.click(second, DOWNLOAD, "Reload to apply")
        self.assertEqual(self.get(second, NOTE), "edited")

        other = self.open_page(3, 390)
        self.click(other, DOWNLOAD, "Downloaded 0 records")
        self.assertIsNone(self.get(other, NOTE))
        for profile in (4, 5):
            outside = self.open_page(profile, 390)
            self.click(outside, DOWNLOAD, "Sign in before syncing")
            self.assertEqual(self.events[-1], (profile, "GET", 401))
            self.assertIsNone(self.get(outside, NOTE))
        self.assertFalse(self.errors)


if __name__ == "__main__":
    unittest.main()
