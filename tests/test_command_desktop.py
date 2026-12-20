"""Exercise the existing command directory against an isolated SEC report."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import subprocess
import sys
import tempfile
from threading import Thread
import unittest

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sync_playwright = None


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


class DirectoryDesktop(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_directory_and_workspaces(self):
        from browser_financials import fixture

        with sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "report"
            fixture(root)
            handler = partial(Quiet, directory=str(root))
            with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    subprocess.run(
                        [sys.executable, "-u", str(Path(__file__).with_name("browser_command_directory.py")),
                         f"http://127.0.0.1:{server.server_port}/"],
                        check=True, timeout=150,
                    )
                finally:
                    server.shutdown()
                    thread.join()
