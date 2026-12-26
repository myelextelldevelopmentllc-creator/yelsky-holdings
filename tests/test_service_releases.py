"""Build cutoffs and source fidelity for the fixed services archive."""

from collections import Counter
from datetime import date, timedelta
import json
from unittest import TestCase
from unittest.mock import patch

from research import service_releases as service


class ServiceReleases(TestCase):
    def test_release_days_are_excluded_even_for_earlier_observations(self):
        archive = service.published_service_releases("2026-12-25")
        self.assertEqual(len(archive), 11)
        for index, issue in enumerate(archive):
            day = date.fromisoformat(issue["published"][:10])
            on = service.published_service_releases(day.isoformat())
            after = service.published_service_releases((day + timedelta(days=1)).isoformat())
            self.assertEqual(on, archive[:index])
            self.assertEqual(after, archive[:index + 1])
            self.assertNotIn(issue["source"], json.dumps(on))
        self.assertEqual(service.published_service_releases("2016-12-31"), [])
        self.assertEqual(archive[-1]["tables"][1]["rows"][9]["balances"][5], 22698)

    def test_malformed_dates_or_changed_asset_fail_closed(self):
        for stamp in [None, "2026-02-29", "2026-12-08T08:30", "20261209", "2026-W40-6", 1]:
            with self.assertRaises(ValueError):
                service.published_service_releases(stamp)
        for edited in [b"[]", service._BOOK.read_bytes().replace(b"22698", b"22699", 1)]:
            with patch.object(service, "_BOOK") as resource:
                resource.read_bytes.return_value = edited
                with self.assertRaisesRegex(ValueError, "reviewed editions"):
                    service.published_service_releases("2026-12-25")

    def test_complete_grids_and_suppression(self):
        archive = service.published_service_releases("2026-12-25")
        counts, marks = Counter(), Counter()
        for release in archive:
            for table in release["tables"]:
                kind = table["kind"]
                rows = table["rows"]
                self.assertEqual(len(rows), {"detail": 73, "category": 12, "partner": 27}[kind])
                self.assertEqual(len(set(row["name"] for row in rows)), len(rows))
                self.assertTrue(set(table["revised"]) <= set(table["periods"]))
                for row in rows:
                    keys = ["exports", "imports"] + (["balances"] if kind == "partner" else [])
                    for key in keys:
                        self.assertEqual(len(row[key]), len(table["periods"]))
                        counts[kind] += len(row[key])
                        marks.update(x for x in row[key] if type(x) is not int or x == 0)
                    if kind == "partner":
                        for x, m, b in zip(*(row[key] for key in keys), strict=True):
                            if row["name"] == "CAFTA-DR":
                                self.assertEqual((x, m, b), ("n.a.",) * 3)
                            else:
                                self.assertLessEqual(abs(b - (x - m)), 1)
        self.assertEqual(counts, {"detail": 4380, "partner": 2916, "category": 8280})
        self.assertEqual(marks, {"(D)": 189, "(*)": 128, 0: 27, "n.a.": 108})
