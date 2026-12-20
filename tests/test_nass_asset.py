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

    def test_harvest_and_production_against_usda_totals(self):
        # Published national totals in thousands. Exclude the US row in the app.
        area = [[81337, 82313, 85388], [82313, 85318, 79207], [84988, 78705, 86513],
                [78705, 86506, 82896], [86506, 83046, 91258]]
        output = [[13619928, 14111449, 15115170], [14111449, 15073820, 13729719],
                  [15017788, 13650531, 15341595], [13650531, 15340520, 14866744],
                  [15340520, 14891756, 17020549]]
        for i, edition in enumerate(_nass_corn_archive("2026-01-12")["releases"]):
            for j, yields in enumerate(edition["values"]):
                acres = edition["harvested"][j]
                bushels = edition["production"][j]
                self.assertEqual(sum(v for v in acres if v is not None), area[i][j])
                self.assertEqual(sum(v for v in bushels if v is not None), output[i][j])
                for a, b, y in zip(acres, bushels, yields, strict=True):
                    if y is None:
                        self.assertEqual((a, b), (None, None))
                    else:
                        self.assertGreater(a, 0)
                        self.assertEqual(a * y, b)

    def test_corn_stage_editions(self):
        self.assertEqual(_nass_corn_archive("2024-05-19")["progress"], [])
        before = _nass_corn_archive("2025-09-14")
        self.assertEqual(len(before["progress"]), 5)
        self.assertNotIn("prog3725", json.dumps(before))
        data = _nass_corn_archive("2025-09-15")
        states = data["progressStates"]
        self.assertEqual(len(set(states)), 18)
        self.assertTrue(set(states).issubset(data["states"]))
        self.assertEqual([r["known"] for r in data["progress"]], [
            "2024-05-20", "2024-07-29", "2024-09-16",
            "2025-05-19", "2025-07-28", "2025-09-15",
        ])
        totals = []
        for week in data["progress"]:
            self.assertLess(week["week"], week["known"])
            self.assertEqual(urlparse(week["url"]).hostname, "esmis.nal.usda.gov")
            for stage in week["stages"]:
                self.assertIn(stage["page"], (1, 2))
                for name in ("reported", "previous", "priorYear", "average"):
                    self.assertEqual(len(stage[name]), 18)
                    self.assertTrue(all(type(n) is int and 0 <= n <= 100 for n in stage[name]))
                totals.append(sum(stage["reported"]))
        # Transcription checks, not national estimates.
        self.assertEqual(totals, [1209, 730, 1345, 572, 1512, 863, 287,
                                  1324, 852, 1305, 525, 1484, 800, 253])
