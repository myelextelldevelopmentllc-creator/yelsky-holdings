import json
import tempfile
import unittest
from pathlib import Path

from research.report import write_report_chunks
from research.refresh import validate_site_assets


class ReportAssetTests(unittest.TestCase):
    def test_large_universe_is_split_below_cloudflare_limit(self):
        with tempfile.TemporaryDirectory() as tmp:
            rows = [{"ticker": f"DEMO{i}", "name": "x" * 6200} for i in range(5000)]
            data = {"as_of": "2026-11-16", "rows": rows}
            self.assertGreater(len(json.dumps(data).encode()), 25 * 1024 * 1024)
            output = Path(tmp) / "index.html"
            page = write_report_chunks(data, output)
            self.assertEqual(page["rows"], [])
            self.assertLess(len(json.dumps(page)), 10000)
            recovered = []
            for chunk in page["row_chunks"]:
                file = Path(tmp) / chunk["path"]
                self.assertLessEqual(file.stat().st_size, 1024 * 1024)
                payload = json.loads(file.read_text())
                self.assertEqual(payload["build_id"], page["data_build_id"])
                self.assertEqual(len(payload["rows"]), chunk["count"])
                recovered.extend(payload["rows"])
            self.assertEqual(recovered, rows)
            self.assertEqual(page["row_count"], 5000)
            validate_site_assets(Path(tmp))

    def test_oversized_individual_record_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(ValueError, "company record"):
                write_report_chunks({"rows": [{"name": "x" * 2048}]}, Path(tmp) / "index.html", 1024)

    def test_asset_preflight_rejects_oversized_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "index.html").write_bytes(b"x" * 11)
            with self.assertRaisesRegex(ValueError, "Keeping previous site"):
                validate_site_assets(root, max_bytes=10)
