"""Two isolated Chromium devices, generated report, and a local Worker over pipes."""
from contextlib import ExitStack
import json
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from time import monotonic
import unittest
from urllib.parse import urlsplit

try:
    from playwright.sync_api import expect, sync_playwright
except ImportError:
    sync_playwright = None

# The Worker origin policy remains intact. Both URLs are intercepted locally.
SITE = "https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev/"
VAULT = "https://yelsky-connected.myel-extelldevelopmentllc.workers.dev/vault"
NOTE = "yelsky.note.device"
DRAFT = "yelsky.note.other"
LIST = "yelsky.watchlist.v1"
BRAIN = "yelsky.brain.notes.general"
PRIVATE = "yelsky.shell.v1.pins"
LEDGER = "yelsky.terminal.ledger"


@unittest.skipUnless(sync_playwright and shutil.which("node"), "requires Chromium, Playwright and Node")
class VaultDevices(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from browser_financials import fixture
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.root = Path(stack.enter_context(TemporaryDirectory()))
        fixture(cls.root)
        pw = stack.enter_context(sync_playwright())
        chromium = pw.chromium.executable_path
        if not Path(chromium).is_file():
            chromium = shutil.which("chromium")
        if not chromium:
            raise unittest.SkipTest("requires Chromium")
        cls.browser = pw.chromium.launch(executable_path=chromium, args=["--host-resolver-rules=MAP * ~NOTFOUND"])
        stack.callback(cls.browser.close)

    def setUp(self):
        self.down, self.lost_ack, self.cancel = set(), set(), set()
        self.calls, self.errors = [], []
        self.defer = self.deferred = None
        self.hold_request = self.release_before_retry = False
        self.held_request = self.original_status = None
        self.worker = subprocess.Popen(
            ["node", "tests/test_vault_devices.cjs", "--fixture"],
            env={"PATH": os.environ["PATH"]}, text=True, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
        )
        self.addCleanup(self.close_worker)
        self.a, self.b = self.device(1, 1440), self.device(2, 390)

    def close_worker(self):
        self.worker.stdin.close()
        self.worker.stdout.close()
        self.assertEqual(self.worker.wait(timeout=10), 0)
        self.assertFalse(self.errors)

    def dispatch(self, message):
        self.worker.stdin.write(json.dumps(message)+"\n")
        self.worker.stdin.flush()
        return json.loads(self.worker.stdout.readline())

    def route(self, route, device):
        req = route.request
        if req.url.startswith(SITE):
            path = (self.root / (urlsplit(req.url).path.strip("/") or "index.html")).resolve()
            if self.root in path.parents and path.is_file() and req.method == "GET":
                return route.fulfill(path=path)
            return route.fulfill(status=404)
        if req.url != VAULT:
            return route.abort()
        if (device, req.method) in self.down:
            return route.abort("internetdisconnected")
        headers = {k: v for k, v in req.headers.items() if k in ("origin", "authorization", "if-match")}
        message = {"method": req.method, "headers": headers, "body": req.post_data}
        if device == 2 and req.method == "PUT":
            if self.hold_request:
                self.hold_request = False
                self.held_request = message
                return route.abort("internetdisconnected")
            if self.release_before_retry and self.held_request:
                self.original_status = self.dispatch(self.held_request)["status"]
                self.held_request = None
        packet = self.dispatch(message)
        self.calls.append((device, req.method, packet["status"]))
        if req.method == "PUT" and device in self.lost_ack and packet["status"] == 200:
            self.lost_ack.remove(device)
            return route.abort("internetdisconnected")
        if self.defer == (device, req.method):
            self.defer = None
            self.deferred = route, packet
            return
        return route.fulfill(**packet)

    def wait_for_reply(self, page):
        deadline = monotonic() + 12
        while self.deferred is None and monotonic() < deadline:
            page.wait_for_timeout(50)
        self.assertTrue(self.deferred is not None, "The Worker did not receive the deferred request")

    def release_reply(self):
        route, packet = self.deferred
        self.deferred = None
        route.fulfill(**packet)

    def device(self, number, width):
        context = self.browser.new_context(viewport={"width": width, "height": 900}, service_workers="block")
        self.addCleanup(context.close)
        context.route("**/*", lambda route: self.route(route, number))
        page = context.new_page()
        page.set_default_timeout(9000)
        page.on("pageerror", lambda _: self.errors.append(number))
        page.on("dialog", lambda d: d.dismiss() if any(d.message.startswith(s) for s in self.cancel) else d.accept())
        page.goto(SITE+"#storage")
        expect(page.locator("#pairing-code")).to_be_visible()
        return page

    @staticmethod
    def status(page, text):
        expect(page.locator("#device-vault [role=status]")).to_contain_text(text, timeout=9000)

    def click(self, page, name, text):
        page.locator("#vault-"+name).click()
        self.status(page, text)
        expect(page.locator("#vault-lock")).to_be_enabled()

    def wake(self, page, text):
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        self.status(page, text)

    @staticmethod
    def enter(page, value):
        page.eval_on_selector("#pairing-code", """(el,v)=>{
          el.value=v; el.dispatchEvent(new Event('input',{bubbles:true}));
        }""", value)

    @staticmethod
    def edit(page, values):
        page.evaluate("""entries=>{ for(const [key,value] of entries)
          if(value===null) localStorage.removeItem(key); else localStorage.setItem(key,value);
        }""", list(values.items()))

    @staticmethod
    def read(page, key):
        return page.evaluate("key=>localStorage.getItem(key)", key)

    @staticmethod
    def trusted(page):
        return page.evaluate("""() => new Promise((resolve,reject)=>{
          const request=indexedDB.open("yelsky.private-sync",1);
          request.onerror=()=>reject(Error("Device store unavailable"));
          request.onsuccess=()=>{
            const db=request.result, count=db.transaction("device").objectStore("device").count("pair");
            count.onsuccess=()=>{db.close(); resolve(count.result===1)};
            count.onerror=()=>reject(Error("Cannot count trusted devices"));
          };
        })""")

    def pair(self, automatic=True):
        self.edit(self.a, {NOTE:"begin", LIST:'["initial"]', BRAIN:'[{"note":"fixture"}]',
                           PRIVATE:'["local"]', LEDGER:"[]"})
        self.click(self.a, "create", "Save this code")
        code = self.a.locator("#pairing-code").input_value()
        self.assertTrue(len(code) == 86)
        self.click(self.a, "save", "version 1")
        self.enter(self.b, code)
        self.click(self.b, "restore", "Restored")
        self.assertEqual(self.read(self.b, NOTE), "begin")
        self.assertEqual(self.read(self.b, BRAIN), '[{"note":"fixture"}]')
        self.assertEqual(self.read(self.b, LEDGER), "[]")
        self.assertNotEqual(self.read(self.b, PRIVATE), '["local"]')
        if not automatic:
            return code
        for page in (self.a, self.b):
            self.click(page, "auto", "checked")
            self.assertTrue(self.trusted(page))
            self.assertFalse(bool(page.locator("#pairing-code").input_value()))
        return code

    def test_stale_save_and_delete_preserve_newer_revision(self):
        a, b = self.a, self.b
        self.pair(automatic=False)
        self.edit(b, {NOTE:"newer"})
        self.click(b, "save", "version 2")
        self.click(a, "save", "vault changed")
        self.click(a, "delete", "vault changed")
        self.assertIn((1, "PUT", 409), self.calls)
        self.assertIn((1, "DELETE", 409), self.calls)
        self.assertEqual(self.read(a, NOTE), "begin")
        self.edit(a, {DRAFT:"local only"})
        self.click(a, "restore", "Restored")
        self.assertEqual(self.read(a, NOTE), "newer")
        self.assertEqual(self.read(a, DRAFT), "local only")

    def test_disjoint_merge_and_conflicting_deletion(self):
        a, b = self.a, self.b
        self.pair()
        self.down.add((2, "GET"))
        self.edit(b, {DRAFT:"offline", LIST:'["initial","phone"]'})
        self.wake(b, "Sync pending")
        self.edit(a, {NOTE:"online", LIST:'["desktop"]'})
        self.wake(a, "version 2")
        self.down.clear()
        self.wake(b, "version 3")
        self.wake(a, "version 3")
        for page in (a, b):
            self.assertEqual(self.read(page, DRAFT), "offline")
            self.assertEqual(self.read(page, NOTE), "online")
            self.assertCountEqual(json.loads(self.read(page, LIST)), ["desktop", "phone"])
        b.reload()
        self.status(b, "checked")
        self.down.add((2, "GET"))
        self.edit(b, {NOTE:"edits"})
        self.edit(a, {NOTE:None})
        self.wake(a, "version 4")
        self.down.clear()
        self.wake(b, "Sync paused")
        self.cancel.add("Apply these")
        self.click(b, "pause", "Sync paused")
        self.assertEqual(self.read(b, NOTE), "edits")
        self.assertIsNone(self.read(a, NOTE))
        self.cancel.clear()
        self.click(b, "pause", "version 5")
        self.assertIsNone(self.read(b, NOTE))
        self.wake(a, "version 5")

        # Review the other way too, retaining an offline edit on this device.
        self.down.add((2, "GET"))
        self.edit(b, {DRAFT:"phone version"})
        self.edit(a, {DRAFT:"desktop version"})
        self.wake(a, "version 6")
        self.down.clear()
        self.wake(b, "Sync paused")
        self.cancel.add("Use the other device")
        self.click(b, "pause", "version 7")
        self.cancel.clear()
        self.wake(a, "version 7")
        self.assertEqual(self.read(a, DRAFT), "phone version")
        self.click(a, "pause", "Automatic sync off")
        a.reload()
        expect(a.locator("#vault-create")).to_be_enabled()
        self.assertFalse(self.trusted(a))
        self.edit(b, {DRAFT:"after pause"})
        self.wake(b, "version 8")
        self.assertEqual(self.read(a, DRAFT), "phone version")
        self.click(b, "lock", "Automatic sync off")
        self.assertFalse(self.trusted(b))
        self.assertTrue(all(code == 200 for _, method, code in self.calls if method == "PUT"))

    def test_failed_put_preserves_both_sides_until_acknowledged(self):
        a, b = self.a, self.b
        self.pair()
        self.down.add((2, "PUT"))
        self.edit(a, {NOTE:"intermediate"})
        self.wake(a, "version 2")
        self.edit(b, {DRAFT:"local change"})
        self.wake(b, "Sync pending")
        self.assertEqual(self.read(b, NOTE), "begin")
        self.assertEqual(self.read(b, DRAFT), "local change")
        self.edit(a, {NOTE:"latest"})
        self.wake(a, "version 3")
        self.down.clear()
        b.evaluate("window.dispatchEvent(new Event('online'))")
        self.status(b, "version 4")
        self.wake(a, "version 4")
        for page in (a, b):
            self.assertEqual(self.read(page, NOTE), "latest")
            self.assertEqual(self.read(page, DRAFT), "local change")

        # A lost acknowledgement is different from an undelivered request.
        self.lost_ack.add(2)
        self.edit(b, {DRAFT:"sent once"})
        self.wake(b, "Sync pending")
        self.wake(a, "version 5")
        self.wake(b, "version 5")
        self.assertEqual(self.read(a, DRAFT), "sent once")
        self.assertEqual(sum(method == "PUT" for _, method, _ in self.calls), 5)

    def test_undo_after_lost_reply_survives_reload_and_review(self):
        a, b = self.a, self.b
        self.pair()
        self.lost_ack.add(2)
        self.edit(b, {NOTE:None})
        self.wake(b, "Sync pending")
        self.assertIn((2, "PUT", 200), self.calls)
        self.edit(b, {NOTE:"begin"})
        b.reload()
        self.status(b, "Sync paused")
        self.assertEqual(self.read(b, NOTE), "begin")
        self.cancel.add("Use the other device")
        self.click(b, "pause", "version 3")
        self.wake(a, "version 3")
        self.assertEqual(self.read(a, NOTE), "begin")

    def undo_before_delivery(self):
        self.pair()
        self.hold_request = True
        self.edit(self.b, {NOTE:None})
        self.wake(self.b, "Sync pending")
        self.assertTrue(self.held_request is not None)
        self.edit(self.b, {NOTE:"begin"})

    def test_retry_fences_off_late_delete_after_reload(self):
        self.undo_before_delivery()
        self.b.reload()
        self.status(self.b, "version 2")
        self.assertEqual(self.dispatch(self.held_request)["status"], 409)
        self.held_request = None
        self.wake(self.a, "version 2")
        self.b.reload()
        self.status(self.b, "version 2")
        for page in (self.a, self.b):
            self.assertEqual(self.read(page, NOTE), "begin")

    def test_delete_wins_race_between_retry_read_and_write(self):
        self.undo_before_delivery()
        self.release_before_retry = True
        self.wake(self.b, "vault changed")
        self.assertEqual(self.original_status, 200)
        self.assertIn((2, "PUT", 409), self.calls)
        self.b.reload()
        self.status(self.b, "Sync paused")
        self.assertEqual(self.read(self.b, NOTE), "begin")
        self.cancel.add("Use the other device")
        self.click(self.b, "pause", "version 3")
        self.wake(self.a, "version 3")
        for page in (self.a, self.b):
            self.assertEqual(self.read(page, NOTE), "begin")

    def test_undo_during_a_mixed_write_keeps_both_edits(self):
        a, b = self.a, self.b
        self.pair()
        self.edit(a, {DRAFT:"incoming"})
        self.wake(a, "version 2")
        self.defer = (2, "PUT")
        self.edit(b, {NOTE:None})
        b.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        self.wait_for_reply(b)
        self.edit(b, {NOTE:"begin"})
        self.release_reply()
        self.status(b, "Sync pending")
        self.wake(b, "Sync paused")
        self.assertEqual(self.read(b, NOTE), "begin")
        self.cancel.add("Use the other device’s version of note.device?")
        self.click(b, "pause", "version 4")
        self.assertEqual(self.read(b, NOTE), "begin")
        self.assertEqual(self.read(b, DRAFT), "incoming")

    def test_device_checkpoint_abort_precedes_local_changes(self):
        a, b = self.a, self.b
        self.pair()
        self.edit(a, {NOTE:None, DRAFT:"incoming"})
        self.wake(a, "version 2")
        b.evaluate("""() => {
          const original=IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put=function(record,key) {
            const result=original.call(this,record,key);
            if(this.name==="device" && key==="pair") {
              IDBObjectStore.prototype.put=original;
              this.transaction.abort();
            }
            return result;
          };
        }""")
        self.wake(b, "Sync pending")
        self.assertEqual(self.read(b, NOTE), "begin")
        self.assertIsNone(self.read(b, DRAFT))
        self.wake(b, "Sync paused")
        self.assertEqual(self.read(b, NOTE), "begin")

    def test_manual_restore_cancelled_by_lock_in_another_tab(self):
        b = self.b
        self.pair(automatic=False)
        tab = b.context.new_page()
        tab.goto(SITE+"#storage")
        self.edit(b, {NOTE:"local update"})
        self.defer = (2, "GET")
        b.locator("#vault-restore").click()
        self.wait_for_reply(b)
        self.click(tab, "lock", "Automatic sync off")
        self.status(b, "Locked on another tab")
        self.release_reply()
        expect(b.locator("#vault-lock")).to_be_enabled()
        self.status(b, "Locked on another tab")
        self.assertEqual(self.read(b, NOTE), "local update")

    def test_quota_failure_rolls_back_every_changed_note(self):
        a, b = self.a, self.b
        self.pair(automatic=False)
        keys = b.evaluate("""() => {
          localStorage.setItem("fixture.filler","");
          for(const letter of "abc") localStorage.setItem("yelsky.note.quota."+letter,"");
          return Object.keys(localStorage).filter(k=>k.startsWith("yelsky.note.quota."));
        }""")
        original = ["x"*60000, "y"*100, "z"*100]
        self.edit(b, dict(zip(keys, original)))
        self.edit(a, dict(zip(keys, ["a"*100, "b"*50000, "c"*50000])))
        self.click(a, "save", "version 2")
        b.evaluate("""() => {
          let size=0;
          for(let step=2**22; step>=1024; step/=2) {
            try { localStorage.setItem("fixture.filler","x".repeat(size+step)); size+=step; }
            catch(error) { if(error.name!=="QuotaExceededError") throw error; }
          }
          localStorage.setItem("fixture.filler","x".repeat(size-4096));
        }""")
        self.click(b, "restore", "Previous records restored")
        self.assertTrue(all(self.read(b, k)==v for k,v in zip(keys, original)))

    def test_recreated_snapshot_is_not_a_batch_of_local_deletions(self):
        a, b = self.a, self.b
        code = self.pair()
        self.down.add((2, "GET"))
        self.click(a, "lock", "Automatic sync off")
        self.enter(a, code)
        self.click(a, "restore", "Restored")
        self.click(a, "delete", "deleted")
        self.edit(a, {NOTE:None, DRAFT:"different snapshot"})
        self.enter(a, code)
        self.click(a, "save", "version 1")
        self.down.clear()
        self.wake(b, "Sync paused")
        self.assertEqual(self.read(b, NOTE), "begin")
        self.assertIsNone(self.read(b, DRAFT))
        self.click(b, "lock", "Automatic sync off")
        self.enter(b, code)
        self.click(b, "restore", "Restored")
        self.assertEqual(self.read(b, NOTE), "begin")
        self.assertEqual(self.read(b, DRAFT), "different snapshot")

    def test_deleted_remote_preserves_device_records(self):
        a, b = self.a, self.b
        code = self.pair()
        self.click(a, "lock", "Automatic sync off")
        self.enter(a, code)
        self.click(a, "restore", "Restored")
        self.click(a, "delete", "deleted")
        self.assertEqual(self.read(a, NOTE), "begin")
        self.wake(b, "No snapshot")
        self.assertEqual(self.read(b, NOTE), "begin")
        self.status(b, "Sync paused")
        self.assertIn((1, "DELETE", 204), self.calls)
        self.assertIn((2, "GET", 404), self.calls)
        before = list(self.calls)
        b.reload()
        self.status(b, "Sync paused")
        expect(b.locator("#vault-pause")).to_be_disabled()
        self.assertEqual(self.calls, before)
        self.click(b, "lock", "Automatic sync off")


if __name__ == "__main__":
    unittest.main()
