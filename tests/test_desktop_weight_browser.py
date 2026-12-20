"""Check custom factor coverage on a loopback Graphite report."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import tempfile
from threading import Thread
import unittest

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sync_playwright = None


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class DesktopWeightCoverage(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires the UI dependencies")
    def test_missing_and_zero_percentiles(self):
        from browser_financials import fixture

        with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            root = Path(tmp) / "report"
            fixture(root)
            handler = partial(QuietHandler, directory=str(root))
            with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    url = f"http://127.0.0.1:{server.server_port}/"
                    browser = pw.chromium.launch()
                    for width in (1280, 1440, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            self.check_width(browser, width, url)
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check_width(self, browser, width, url):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.set_default_timeout(20000)
        page.goto(url + "#universe")
        form = page.locator("#scan-form")
        form.wait_for(state="visible")
        form.get_by_text("Customize factor weights", exact=True).click()
        custom = form.locator("#scan-custom")
        custom.check()
        inputs = form.locator("#scan-weights input")
        self.assertGreaterEqual(inputs.count(), 2)
        for index in range(inputs.count()):
            inputs.nth(index).fill("50" if index < 2 else "0")
        # Keep the generated form and its selection. Exercise saved-score and
        # missing-input states on an isolated row without editing the dataset.
        result = page.evaluate("""() => {
          const config=scanConfig(), keys=Object.keys(config.weights).filter(k=>config.weights[k]>0);
          if(keys.length!==2) throw Error("Expected two positive weights");
          const spec={...report.screen_configs[config.strategy],min_weight_coverage:.75};
          const sample=structuredClone(report.rows[0]);
          const base={strategy:config.strategy,weights:config.weights,minScore:0,minMargin:null,limit:1};
          const check=(p,threshold)=>{
            sample.screens={[base.strategy]:{score:50,components:{
              [keys[0]]:{percentile:90},[keys[1]]:{percentile:p}
            }}};
            const settings={...spec,min_weight_coverage:threshold};
            const verdict=terminalCheckRows(sample,base,settings);
            const scan=localScan([sample],base,settings);
            return [verdict.tests[1][1],verdict.tests[1][2],scan.matches[0]?.score??null];
          };
          return [check(null,.75),check(null,.5),check(0,.75),check("0",.75)];
        }""")
        self.assertEqual(result, [
            ["Unavailable", "Missing", None], [90, "Pass", 90],
            [45, "Pass", 45], ["Unavailable", "Missing", None],
        ])
        custom.uncheck()
        self.assertFalse(custom.is_checked())
        self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        self.assertFalse(errors)
        print(width, "Desktop weight coverage and terminal verdicts passed", flush=True)
        page.close()
