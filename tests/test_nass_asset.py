"""The HTML build must omit future editions, including their download URLs."""
import json
import unittest
from urllib.parse import urlparse

from research.report import _nass_corn_archive


class NassAssetTests(unittest.TestCase):
    def test_release_boundaries(self):
        self.assertEqual(_nass_corn_archive("2022-01-11")["releases"], [])
        archive = _nass_corn_archive("2026-01-11")
        self.assertEqual(len(archive["releases"]), 4)
        self.assertNotIn("cropan26", json.dumps(archive))
        self.assertEqual(len(_nass_corn_archive("2026-01-12")["releases"]), 5)

    def test_historical_columns(self):
        data = _nass_corn_archive("2026-01-12")
        self.assertEqual(len(set(data["states"])), 48)
        self.assertNotIn("United States", data["states"])
        dates = ["2022-01-12", "2023-01-12", "2024-01-12", "2025-01-10", "2026-01-12"]
        totals = [[6552, 6692, 7010], [6692, 7006, 6589], [7006, 6589, 6974],
                  [6589, 6974, 6585], [6974, 6585, 7107]]
        for i, edition in enumerate(data["releases"]):
            link = urlparse(edition["url"])
            self.assertEqual((link.scheme, link.netloc), ("https", "esmis.nal.usda.gov"))
            self.assertTrue(link.path.endswith(f"/cropan{22+i}.pdf"))
            self.assertEqual(link.fragment, "page=10" if i else "page=11")
            self.assertEqual(edition["first"], 2019+i)
            self.assertEqual(edition["known"], dates[i])
            self.assertEqual(len(edition["values"]), 3)
            for j, column in enumerate(edition["values"]):
                self.assertEqual(len(column), 48)
                self.assertEqual(column.count(None), 7)
                self.assertEqual(sum(v for v in column if v is not None), totals[i][j])
