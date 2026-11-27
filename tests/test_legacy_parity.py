"""Static compatibility contract: additive UI changes allowed; removals need review."""
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONTRACT = json.loads((ROOT / "docs/blueprint/legacy_parity_contract.json").read_text(encoding="utf-8"))

class LegacyParityTests(unittest.TestCase):
    def setUp(self):
        self.html = (ROOT / "research/dashboard.html").read_text(encoding="utf-8")

    def assert_preserved(self, baseline, current):
        self.assertFalse(set(baseline) - set(current), "Missing legacy identifiers: " + ", ".join(sorted(set(baseline) - set(current))))

    def attr(self, name):
        return re.findall(r'\b' + re.escape(name) + r'="([^"]+)"', self.html)

    def test_legacy_routes_and_tabs(self):
        for attribute, values in (
            ("data-route", CONTRACT["routes"]),
            ("data-terminal-tab", CONTRACT["terminal_tabs"]),
            ("data-workspace", CONTRACT["workspaces"]),
            ("data-terminal-panel", CONTRACT["terminal_panels"]),
        ):
            with self.subTest(attribute=attribute):
                self.assert_preserved(values, self.attr(attribute))
        for route in CONTRACT["routes"]:
            self.assertIn('href="#' + route + '"', self.html)

    def test_static_dom_and_controls(self):
        self.assert_preserved(CONTRACT["static_dom_ids"], self.attr("id"))
        current = re.findall(r'<(?:button|input|select|textarea|form|a|dialog|details)\b[^>]*\bid="([^"]+)"', self.html)
        self.assert_preserved(CONTRACT["static_control_ids"], current)

    def test_storage_literals(self):
        for path, keys in CONTRACT["storage_literals_by_file"].items():
            text = (ROOT / path).read_text(encoding="utf-8")
            for key in keys:
                with self.subTest(path=path, key=key):
                    self.assertIn(key, text)
        terminal = (ROOT / "research/terminal.js").read_text(encoding="utf-8")
        for key in CONTRACT["terminal_storage_suffixes"]:
            self.assertRegex(terminal, r'terminal(?:Store|Save)\(\s*["\']' + re.escape(key) + r'["\']')

    def test_api_paths(self):
        worker = (ROOT / "cloudflare/worker.mjs").read_text(encoding="utf-8")
        for route in CONTRACT["api_path_literals"]:
            self.assertIn(route, worker)

if __name__ == "__main__":
    unittest.main()
