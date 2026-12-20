"""Exercise actual vault encryption in two isolated browsers against an in-memory transport."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import unittest

try:
    from playwright.sync_api import expect, sync_playwright
except ImportError:
    sync_playwright = None

VAULT = "https://yelsky-connected.myel-extelldevelopmentllc.workers.dev/vault"
TEMPLATES = "yelsky.shell.v1.templates"


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


@unittest.skipUnless(sync_playwright, "requires UI dependencies")
class VaultTemplatesBrowser(unittest.TestCase):
    def test_paired_templates(self):
        from browser_financials import fixture
        with sync_playwright() as pw, TemporaryDirectory() as folder:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            fixture(Path(folder))
            with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=folder)) as server:
                self.origin = f"http://127.0.0.1:{server.server_port}/"
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    browser = pw.chromium.launch()
                    self.exercise(browser)
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def transport(self, route, device):
        request = route.request
        if request.url.startswith(self.origin):
            return route.continue_()
        if request.url != VAULT:
            return route.abort()
        headers = {"Access-Control-Allow-Origin": "*",
                   "Access-Control-Allow-Headers": "Authorization, If-Match, Content-Type",
                   "Access-Control-Allow-Methods": "GET, PUT, DELETE"}
        if request.method == "OPTIONS":
            return route.fulfill(status=204, headers=headers)
        if device in self.offline:
            return route.fulfill(status=503, headers=headers)
        auth = request.headers["authorization"]
        item = self.store.get(auth, {})
        revision = item.get("revision", 0)
        if request.method == "GET":
            return route.fulfill(status=200 if item else 404, json=item, headers=headers)
        if request.headers["if-match"] != f'"{revision}"':
            return route.fulfill(status=409, headers=headers)
        if request.method == "DELETE":
            del self.store[auth]
            return route.fulfill(status=204, headers=headers)
        self.assertEqual(request.method, "PUT")
        self.assertRegex(request.post_data, r"^[A-Za-z0-9_-]+$")
        self.assertNotIn("Annual", request.post_data)
        self.assertNotIn("synthetic", request.post_data)
        self.store[auth] = {"revision": revision + 1, "box": request.post_data}
        route.fulfill(json={"revision": revision + 1}, headers=headers)

    def exercise(self, browser):
        self.store, self.offline = {}, set()
        errors, prompts, cancel = [], [], set()

        def dialog(message):
            prompts.append(message.message)
            if any(message.message.startswith(text) for text in cancel):
                message.dismiss()
            else:
                message.accept()

        def device(number, width):
            context = browser.new_context(viewport={"width": width, "height": 960}, service_workers="block")
            context.route("**/*", lambda route: self.transport(route, number))
            page = context.new_page()
            page.set_default_timeout(15000)
            page.on("dialog", dialog)
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto(self.origin)
            page.wait_for_function("window.yelskyReportReady===true")
            return page

        def storage(page):
            page.evaluate("location.hash='storage'")
            expect(page.locator("#pairing-code")).to_be_visible()

        def status(page, text):
            expect(page.locator("#device-vault [role=status]")).to_contain_text(text, timeout=15000)

        def wake(page):
            page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")

        def shelf(page):
            nav = page.locator("#shell-navigation")
            if not nav.evaluate("e=>e.open"):
                nav.locator("summary").click()
            return page.locator("#shell-templates")

        def save(page, name):
            shelf(page)
            field = page.locator("#shell-template-name")
            field.fill(name)
            field.press("Enter")
            expect(shelf(page)).to_contain_text(name)

        def remove(page, name):
            shelf(page).get_by_role("button", name="Remove "+name, exact=True).click()

        first, second = device(1, 1440), device(2, 1280)
        first.keyboard.press("Control+k")
        query = first.locator("#terminal-command-query")
        query.fill("AAPL US Equity GP <GO>")
        query.press("Enter")
        expect(first.locator("#gp-plot output")).to_contain_text("2026-09-30")
        first.locator("#shell-research-group").select_option("A")
        first.locator("#shell-inspect").click()
        first.locator("#shell-inspector-group").select_option("A")
        first.locator("#shell-dock").select_option("left")
        save(first, "Annual")
        first.locator("#shell-pin-company").click()
        first.evaluate("""() => {
            localStorage.setItem("yelsky.note.synthetic", "synthetic");
            localStorage.setItem("yelsky.shell.v1.templates.token", "hidden");
            localStorage.setItem("provider.token", "synthetic");
        }""")
        save(second, "Second only")
        for page in (first, second):
            storage(page)
            expect(page.locator("#vault-templates")).not_to_be_checked()
        first.locator("#vault-create").click()
        code = first.locator("#pairing-code").input_value()
        first.locator("#vault-save").click()
        status(first, "version 1")
        second.locator("#pairing-code").fill(code)
        second.locator("#vault-restore").click()
        status(second, "Restored")
        expect(shelf(second)).not_to_contain_text("Annual")
        second.locator("#vault-auto").click()
        status(second, "checked")

        # Cancelling never opts in. Malformed local templates cannot be uploaded.
        cancel.add("Include named")
        first.locator("#vault-templates").click()
        expect(first.locator("#vault-templates")).not_to_be_checked()
        cancel.clear()
        first.locator("#vault-templates").check()
        first.locator("#vault-restore").click()
        status(first, "Restored")
        old = first.evaluate("key=>localStorage.getItem(key)", TEMPLATES)
        first.evaluate("""key=>{const data=JSON.parse(localStorage[key]); data[0].layout.hidden="secret";
                         localStorage[key]=JSON.stringify(data)}""", TEMPLATES)
        first.locator("#vault-save").click()
        status(first, "Invalid or incompatible")
        self.assertEqual(next(iter(self.store.values()))["revision"], 1)
        first.evaluate("([key,value])=>localStorage.setItem(key,value)", [TEMPLATES, old])
        first.locator("#vault-save").click()
        status(first, "version 2")
        wake(second)
        status(second, "Sync paused")
        expect(shelf(second)).not_to_contain_text("Annual")
        second.locator("#vault-lock").click()
        second.locator("#pairing-code").fill(code)
        second.locator("#vault-restore").click()
        status(second, "Opt in")
        second.locator("#vault-save").click()
        status(second, "vault changed")
        self.assertEqual(next(iter(self.store.values()))["revision"], 2)

        # Manual restore updates the visible shelf in place without applying the layout.
        second.locator("#vault-templates").check()
        draft = second.locator("#shell-template-name")
        draft.fill("Keep typing")
        recent = second.evaluate("localStorage.getItem('yelsky.shell.v1.recent')")
        second.locator("#vault-restore").click()
        status(second, "Restored")
        expect(shelf(second)).to_contain_text("Annual")
        expect(shelf(second)).to_contain_text("Second only")
        expect(draft).to_have_value("Keep typing")
        self.assertEqual(second.evaluate("location.hash"), "#storage")
        self.assertEqual(second.evaluate("localStorage.getItem('yelsky.shell.v1.recent')"), recent)
        for key in ("yelsky.shell.v1.pins", "yelsky.shell.v1.templates.token", "provider.token"):
            self.assertIsNone(second.evaluate("k=>localStorage.getItem(k)", key))
        shelf(second).get_by_role("button", name="Annual", exact=True).click()
        expect(second.locator("#shell-evidence")).to_contain_text("AAPL")
        expect(second.locator("#shell-inspector-group")).to_have_value("A")
        expect(second.locator("#shell-dock")).to_have_value("left")
        storage(second)
        for page in (second, first):
            page.locator("#vault-auto").click()
            status(page, "version 3")
            expect(page.locator("#vault-templates")).to_be_checked()
        expect(shelf(first)).to_contain_text("Second only")
        second.reload()
        status(second, "checked")
        expect(second.locator("#vault-templates")).to_be_checked()

        # Concurrent edits to the same name must remain intact until a choice is confirmed.
        self.offline.add(2)
        remove(second, "Annual")
        save(second, "Annual")
        remove(first, "Annual")
        wake(first)
        status(first, "version 4")
        self.offline.clear()
        wake(second)
        status(second, "Sync paused")
        expect(shelf(second)).to_contain_text("Annual")
        cancel.add("Apply these")
        second.locator("#vault-pause").click()
        expect(shelf(second)).to_contain_text("Annual")
        self.assertEqual(next(iter(self.store.values()))["revision"], 4)
        cancel.clear()
        second.locator("#vault-pause").click()
        status(second, "version 5")
        self.assertTrue(any("workspace “Annual”" in prompt for prompt in prompts))
        expect(shelf(second)).not_to_contain_text("Annual")
        expect(shelf(second)).to_contain_text("Second only")
        remove(second, "Second only")
        wake(second)
        status(second, "version 6")
        wake(first)
        status(first, "version 6")
        expect(shelf(first)).to_contain_text("None saved")
        for page in (first, second):
            page.locator("#vault-lock").click()
            status(page, "Locked")
            expect(page.locator("#vault-templates")).not_to_be_checked()
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
        first.locator("#pairing-code").fill(code)
        first.locator("#vault-templates").check()
        first.locator("#vault-restore").click()
        status(first, "Restored")
        first.locator("#vault-delete").click()
        status(first, "deleted")
        self.assertFalse(self.store)
        self.assertEqual(errors, [])
